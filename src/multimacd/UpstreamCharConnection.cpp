/*
* Copyright 2026 eQ-3 AG - All Rights Reserved.
* 
* Licensed under the HMSL 2 (the "License"). You may not use
* this file except in compliance with the License.  You can obtain a copy
* in the file HMSL.txt in the source distribution.
*/

#ifdef WIN32
#include "winsock2.h"
#endif
#include "UpstreamCharConnection.h"
#include <stdio.h>
#include <stdint.h>
#include <errno.h>
#include <string.h>
#include <stdio.h>
#include <sys/types.h>
#include <sys/stat.h>
#include <fcntl.h>
#ifndef WIN32
#include <sys/ioctl.h>
#include <sys/socket.h>
#include <sys/syscall.h>
#include <sys/un.h>
#include <poll.h>
#include <unistd.h>
#else
#define O_NONBLOCK 0
#include <io.h>
#endif
#include "Subsystem.h"
#include "SerialFrame/SerialFrame.h"
#include <Logger.h>

#define EQ3LOOP_IOC_MAGIC  'L'

#define EQ3LOOP_IOCSCREATESLAVE _IOW(EQ3LOOP_IOC_MAGIC,  1, uint32_t)
#define EQ3LOOP_IOCGEVENTS _IOR(EQ3LOOP_IOC_MAGIC,  2, uint32_t)


UpstreamCharConnection::UpstreamCharConnection(Subsystem& subsystem) : _subsystem(subsystem)
{
	_fd = -1;
	_clientFd = -1;
	_unixMode = false;
	_exit = false;
}


UpstreamCharConnection::~UpstreamCharConnection(void)
{
}

bool UpstreamCharConnection::Start( const char* masterdev, const char* slavedev )
{
	if( _thread.joinable() )
	{
		LOG( Logger::LOG_WARNING, "UpstreamCharConnection thread already running" ); 
		return false;
	}
	_fd = SetupDevices( masterdev, slavedev );
	if( _fd < 0 )
	{
		return false;
	}
	_slaveDevice = slavedev;
	_exit = false;
	_thread = tthread::thread( &sThreadFunction, this );
	return true;
}

bool UpstreamCharConnection::Stop()
{
	if( _thread.joinable() )
	{
		_exit = true;
#ifndef WIN32
		pthread_kill( _thread.native_handle(), SIGUSR1 );
#endif
		_thread.join();
		return true;
	}
	return false;
}

int UpstreamCharConnection::SetupDevices( const char* masterdev, const char* slavedev )
{
#ifndef WIN32
	if( strncmp( masterdev, "unix:", 5 ) == 0 )
	{
		std::string dir( masterdev + 5 );
		while( dir.size() > 1 && dir[dir.size() - 1] == '/' )
		{
			dir.erase( dir.size() - 1 );
		}
		std::string sockPath = dir + "/" + slavedev + ".sock";

		struct sockaddr_un addr;
		memset( &addr, 0, sizeof(addr) );
		if( sockPath.size() >= sizeof(addr.sun_path) )
		{
			LOG( Logger::LOG_WARNING, "UpstreamCharConnection unix socket path too long: %s", sockPath.c_str() );
			return -1;
		}

		int fd = socket( AF_UNIX, SOCK_STREAM | SOCK_NONBLOCK | SOCK_CLOEXEC, 0 );
		if( fd < 0 )
		{
			LOG( Logger::LOG_WARNING, "UpstreamCharConnection could not create unix socket %s: %s", sockPath.c_str(), strerror( errno ) );
			return -1;
		}

		unlink( sockPath.c_str() );
		addr.sun_family = AF_UNIX;
		memcpy( addr.sun_path, sockPath.c_str(), sockPath.size() + 1 );

		if( bind( fd, reinterpret_cast<struct sockaddr*>(&addr), sizeof(addr) ) < 0 )
		{
			LOG( Logger::LOG_WARNING, "UpstreamCharConnection could not bind unix socket %s: %s", sockPath.c_str(), strerror( errno ) );
			close( fd );
			return -1;
		}
		if( chmod( sockPath.c_str(), 0660 ) < 0 )
		{
			LOG( Logger::LOG_WARNING, "Cannot set permissions on %s: %s", sockPath.c_str(), strerror(errno) );
			close( fd );
			unlink( sockPath.c_str() );
			return -1;
		}

		if( listen( fd, 1 ) < 0 )
		{
			LOG( Logger::LOG_WARNING, "UpstreamCharConnection could not listen on unix socket %s: %s", sockPath.c_str(), strerror( errno ) );
			close( fd );
			unlink( sockPath.c_str() );
			return -1;
		}

		_unixMode = true;
		_clientFd = -1;
		_socketPath = sockPath;
		LOG( Logger::LOG_INFO, "UpstreamCharConnection listening on unix socket %s", _socketPath.c_str() );
		return fd;
	}
#endif

	int fd = open (masterdev, O_RDWR | O_NONBLOCK);
	if (fd <= 0)
	{
		LOG( Logger::LOG_WARNING, "UpstreamCharConnection could not open master port %s: %s", masterdev, strerror( errno ) ); 
		return -1;
	}

#ifndef WIN32
	//setup the slave device
	if( ioctl( fd, EQ3LOOP_IOCSCREATESLAVE, slavedev ) )
	{
		LOG( Logger::LOG_WARNING, "UpstreamCharConnection could not create slave device %s: %s", slavedev, strerror( errno ) ); 
		close( fd );
		return -1;
	}
#endif

	return fd;
}

void UpstreamCharConnection::OnUpstreamFrame( SerialFrame* frame )
{
	LockGuard lock( _mutex );
	{
		size_t frameLength = frame->GetRawData( _txBuf, sizeof( _txBuf ) );
#ifndef WIN32
		if( _unixMode )
		{
			// Never wait on a slow reader under the subsystem lock. On
			// incomplete output retire this stream before the next frame.
			if( _clientFd >= 0 )
			{
				ssize_t n;
				do {
					n = send( _clientFd, _txBuf, frameLength, MSG_NOSIGNAL );
				} while( n < 0 && errno == EINTR );
				if( n < 0 || static_cast<size_t>(n) != frameLength )
				{
					LOG( Logger::LOG_WARNING, "Unix slave %s incomplete send (%zd/%zu): %s",
						_slaveDevice.c_str(), n, frameLength, n < 0 ? strerror(errno) : "short write" );
					shutdown( _clientFd, SHUT_RDWR );
				}
			}
			delete frame;
			return;
		}
#endif
		size_t written = 0;
		while( written < frameLength )
		{
			int count = write( _fd, _txBuf + written, frameLength - written );
			if( count < 0 )
			{
				LOG( Logger::LOG_WARNING, "UpstreamCharConnection slave device %s write error: %s", _slaveDevice.c_str(), strerror( errno ) ); 
				//Stop(); 
				break;
			}
			if( count == 0 )
			{
				LOG( Logger::LOG_WARNING, "UpstreamCharConnection slave device %s buffer overflow during write %s", _slaveDevice.c_str() ); 
				break;
			}
			written += count;
		}
	}
	LOG( Logger::LOG_DEBUG, "A<: %s", frame->ToString().c_str() );
	delete frame;
}



void UpstreamCharConnection::DisconnectUnixClient()
{
#ifndef WIN32
	bool hadClient = false;
	{
		LockGuard lock( _mutex );
		if( _clientFd >= 0 )
		{
			close( _clientFd );
			_clientFd = -1;
			hadClient = true;
		}
	}
	if( hadClient )
	{
		LOG( Logger::LOG_INFO, "UpstreamCharConnection unix slave %s disconnected", _slaveDevice.c_str() );
		_subsystem.UpstreamDisconnect( this );
	}
#endif
}

void UpstreamCharConnection::ThreadFunctionUnix()
{
#ifndef WIN32
	LOG( Logger::LOG_DEBUG, "UpstreamCharConnection unix slave %s ThreadFunctionUnix() started Id=%ld", _slaveDevice.c_str(), (long)syscall(SYS_gettid) );

	uint8_t buffer[1024];
	size_t bufLength = 0;

	while( !_exit )
	{
		if( _clientFd < 0 )
		{
			pollfd pfd;
			pfd.fd = _fd;
			pfd.events = POLLIN;
			pfd.revents = 0;

			int nEvents = poll( &pfd, 1, 1000 );
			if( nEvents < 0 )
			{
				if( errno == EINTR )
				{
					continue;
				}
				LOG( Logger::LOG_WARNING, "UpstreamCharConnection unix slave %s accept poll error: %s", _slaveDevice.c_str(), strerror( errno ) );
				break;
			}
			if( pfd.revents & (POLLERR | POLLHUP | POLLNVAL) )
			{
				LOG( Logger::LOG_WARNING, "Unix listener failed: %s", _socketPath.c_str() );
				break;
			}
			if( !(pfd.revents & POLLIN) )
				continue;
			int cfd = accept4( _fd, NULL, NULL, SOCK_NONBLOCK | SOCK_CLOEXEC );
			if( cfd < 0 )
			{
				if( errno == EINTR || errno == EAGAIN || errno == ECONNABORTED )
					continue;
				LOG( Logger::LOG_WARNING, "Unix accept failed on %s: %s", _socketPath.c_str(), strerror(errno) );
				break;
			}
			bufLength = 0;
			_subsystem.ResetDownstreamParser();
			{
				LockGuard lock( _mutex );
				_clientFd = cfd;
			}
			if( !_subsystem.UpstreamConnect( this ) )
			{
				LockGuard lock( _mutex );
				close( _clientFd );
				_clientFd = -1;
				continue;
			}
			LOG( Logger::LOG_INFO, "Unix slave %s connected", _slaveDevice.c_str() );
			continue;
		}

		pollfd pfd;
		pfd.fd = _clientFd;
		pfd.events = POLLIN | POLLERR | POLLHUP;
		pfd.revents = 0;

		int nEvents = poll( &pfd, 1, 1000 );
		if( nEvents < 0 )
		{
			if( errno == EINTR )
			{
				continue;
			}
			LOG( Logger::LOG_WARNING, "UpstreamCharConnection unix slave %s poll error: %s", _slaveDevice.c_str(), strerror( errno ) );
			break;
		}

		if( !(pfd.revents & POLLIN) )
		{
			if( pfd.revents & (POLLERR | POLLHUP | POLLNVAL) )
				DisconnectUnixClient();
			continue;
		}

		// POLLIN can accompany HUP. Drain the stream until EOF.
		ssize_t count = read( _clientFd, buffer + bufLength, sizeof(buffer) - bufLength );
		if( count < 0 && (errno == EAGAIN || errno == EINTR) )
			continue;
		if( count <= 0 )
		{
			if( count < 0 )
				LOG( Logger::LOG_WARNING, "Unix read failed: %s", strerror(errno) );
			DisconnectUnixClient();
			continue;
		}
		bufLength += static_cast<size_t>(count);
		while( bufLength )
		{
			size_t consumed = _subsystem.ConsumeDownstreamBytes( buffer, bufLength );
			if( !consumed )
			{
				if( bufLength == sizeof(buffer) )
				{
					LOG( Logger::LOG_WARNING, "Stalled parser on %s", _slaveDevice.c_str() );
					DisconnectUnixClient();
				}
				break;
			}
			bufLength -= consumed;
			if( bufLength )
				memmove( buffer, buffer + consumed, bufLength );
		}
	}

	DisconnectUnixClient();
	close( _fd );
	_fd = -1;
	if( !_socketPath.empty() )
	{
		unlink( _socketPath.c_str() );
	}
	LOG( Logger::LOG_DEBUG, "UpstreamCharConnection unix slave %s ThreadFunctionUnix() ended", _slaveDevice.c_str() );
#endif
}

void UpstreamCharConnection::ThreadFunction()
{
	if( _unixMode )
	{
		ThreadFunctionUnix();
		return;
	}
#ifndef WIN32
	LOG( Logger::LOG_DEBUG, "UpstreamCharConnection slave %s ThreadFunction() started Id=%d", _slaveDevice.c_str(), syscall(SYS_gettid) ); 
#endif

	bool slaveOpen = false;
	uint8_t buffer[1024];
	size_t bufLength = 0;

	while( !_exit )
	{
		if( _fd < 0 )
		{
			LOG( Logger::LOG_WARNING, "UpstreamCharConnection slave %s invalid file descriptor", _slaveDevice.c_str() );
			break;
		}

		pollfd pfd;
		pfd.fd = _fd;
		pfd.events = POLLIN | POLLPRI | POLLERR | POLLHUP;
		pfd.revents = 0;

		int nEvents = poll(&pfd, 1, 5000);
		if( nEvents < 0 )
		{
			if( errno == EINTR )
			{
				continue;
			}
			LOG( Logger::LOG_WARNING, "UpstreamCharConnection slave %s error in poll: %s", _slaveDevice.c_str(), strerror( errno ) );
			break;
		}

		if( pfd.revents & (POLLPRI | POLLERR | POLLHUP) )
		{
			uint32_t slaveEvents = 0;
#ifndef WIN32
			if( ioctl( _fd, EQ3LOOP_IOCGEVENTS, &slaveEvents ) )
			{
				LOG( Logger::LOG_WARNING, "UpstreamCharConnection slave %s error getting events: %s", _slaveDevice.c_str(), strerror( errno ) ); 
				break;
			}
#endif
			//LOG( Logger::LOG_INFO, "UpstreamCharConnection slave device %s events: 0x%04X", _slaveDevice.c_str(), slaveEvents ); 

			if( slaveEvents & SlaveEventClose )
			{
				LOG( Logger::LOG_DEBUG, "UpstreamCharConnection slave device %s closed", _slaveDevice.c_str() ); 
				if( !(slaveEvents & SlaveStateOpen) )
				{
					_subsystem.UpstreamDisconnect( this );
					slaveOpen = false;
				}
			}
			if( slaveEvents & SlaveEventOpen )
			{
				LOG( Logger::LOG_DEBUG, "UpstreamCharConnection slave device %s opened", _slaveDevice.c_str() );
				if( slaveEvents & SlaveStateOpen )
				{
					_subsystem.UpstreamConnect( this );
					slaveOpen = true;
				}
			}
		}

		if( slaveOpen )
		{
			if( pfd.revents & POLLIN )
			{
				int count = read( _fd, buffer + bufLength, sizeof(buffer) - bufLength );
				if( count == 0 )
				{
					LOG( Logger::LOG_DEBUG, "UpstreamCharConnection slave device %s closed after read()", _slaveDevice.c_str() ); 
					_subsystem.UpstreamDisconnect( this );
					slaveOpen = false;
				}else if( count < 0 )
				{
					LOG( Logger::LOG_WARNING, "UpstreamCharConnection slave device %s read error: %s", _slaveDevice.c_str(), strerror( errno ) ); 
					break;
				}else{
					//LOG( Logger::LOG_DEBUG, "UpstreamCharConnection slave device %s read()=%d", _slaveDevice.c_str(), count ); 
					bufLength += count;
					while( bufLength )
					{
						size_t consumed = _subsystem.ConsumeDownstreamBytes( buffer, bufLength );
						if( !consumed )
						{
							break;
						}
						bufLength -= consumed;
						if( bufLength )
						{
							memmove( buffer, buffer + consumed, bufLength );
						}
					}
				}
			}
		}
	}
	LOG( Logger::LOG_DEBUG, "UpstreamCharConnection slave device %s ThreadFunction() ended", _slaveDevice.c_str() ); 
}

