/*
* Copyright 2026 eQ-3 AG - All Rights Reserved.
* 
* Licensed under the HMSL 2 (the "License"). You may not use
* this file except in compliance with the License.  You can obtain a copy
* in the file HMSL.txt in the source distribution.
*/


#include "Network.h"
#include <fcntl.h>
#include <unistd.h>
#include <Logger.h>
#include <stdlib.h>
#include <sys/stat.h>

Network::Network() :
		netState(Disconnected), linkFileErrorOutput(false), ipFileErrorOutput(
				false), internetFileErrorOutput(false) {
	// TODO Automatisch generierter Konstruktorstub

}

Network::~Network() {
	// TODO !CodeTemplates.destructorstub.tododesc!
}

bool Network::isInfoPending() {
	struct stat buffer;
	this->netState = Disconnected;

	if (stat("/var/status/hasLink", &buffer) == 0) {
		this->netState = Network::LinkUp;
		linkFileErrorOutput = false;
	} else {
		if (!linkFileErrorOutput) {
			LOG(Logger::LOG_DEBUG,
					"Network::CheckNetState(): can't open hasLink file");
			linkFileErrorOutput = true;
		}
		return true;
	}

	if (stat("/var/status/hasIP", &buffer) == 0) {
		this->netState = Network::IP;
		ipFileErrorOutput = false;
	} else {
		if (!ipFileErrorOutput) {
			LOG(Logger::LOG_DEBUG,
					"Network::CheckNetState(): can't open hasIP file");
			ipFileErrorOutput = true;
		}
		return true;
	}

	// kept up to date by /bin/checkInternet, which monit runs once per minute
	// as long as the check is not switched off
	if (stat("/var/status/hasInternet", &buffer) == 0
			|| stat("/etc/config/internetCheckDisabled", &buffer) == 0) {
		this->netState = Network::InternetAvailable;
		internetFileErrorOutput = false;
	} else {
		if (!internetFileErrorOutput) {
			LOG(Logger::LOG_DEBUG,
					"Network::CheckNetState(): can't open hasInternet file");
			internetFileErrorOutput = true;
		}
		return true;
	}

	return true;
}

Network::NetworkState Network::getNetState() {
	return this->netState;
}
