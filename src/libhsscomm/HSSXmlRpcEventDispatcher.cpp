/*
* Copyright 2026 eQ-3 AG - All Rights Reserved.
* 
* Licensed under the HMSL 2 (the "License"). You may not use
* this file except in compliance with the License.  You can obtain a copy
* in the file HMSL.txt in the source distribution.
*/

#include <XmlRpc.h>
#include <vector>

#include "HSSXmlRpcEventDispatcher.h"
#include "HSSXmlRpcEventMessage.h"
#include "Logger.h"


using namespace EQ3;
using namespace std;
using namespace XmlRpc;

HSSXmlRpcEventDispatcher::HSSXmlRpcEventDispatcher(string const& url, string const& id)
	: Actor(), m_pClient(NULL)
	, m_clientSendFailureCount(0)
	, m_clientUnreachable(false)
{
	m_droppedEvents = 0;
	pthread_mutex_init(&m_lostMutex, NULL);
	m_pClient = new XmlRpc::XmlRpcClient(url);
	m_url = url;
	m_id = id;
	m_pClient->setTimeout(10000);
}

HSSXmlRpcEventDispatcher::~HSSXmlRpcEventDispatcher()
{
	Actor::Stop();
	m_pClient->close();
	delete m_pClient;
	pthread_mutex_destroy(&m_lostMutex);
}

bool HSSXmlRpcEventDispatcher::IsMaintenanceValue(const string& address, const string& valueKey)
{
	//the values of the maintenance channel of a device (e.g. UNREACH, STICKY_UNREACH,
	//CONFIG_PENDING, LOWBAT) are states, which a receiver may get late; other events may be
	//actions (e.g. PRESS_SHORT), which must not be sent late. PONG answers a ping.
	return address.size() > 2 && address.compare(address.size() - 2, 2, ":0") == 0 && valueKey != "PONG";
}

void HSSXmlRpcEventDispatcher::NoteLost(const string& address, const string& valueKey, const XmlRpcValue& value)
{
	if(!IsMaintenanceValue(address, valueKey)) {
		return;
	}
	pthread_mutex_lock(&m_lostMutex);
	LostValue& lost = m_lostValues[address + "|" + valueKey];
	lost.address = address;
	lost.valueKey = valueKey;
	lost.value = value;
	pthread_mutex_unlock(&m_lostMutex);
}

void HSSXmlRpcEventDispatcher::NoteDelivered(const string& address, const string& valueKey)
{
	if(!IsMaintenanceValue(address, valueKey)) {
		return;
	}
	pthread_mutex_lock(&m_lostMutex);
	m_lostValues.erase(address + "|" + valueKey);
	pthread_mutex_unlock(&m_lostMutex);
}

void HSSXmlRpcEventDispatcher::Dropped(ActorMessage const& message)
{
	//(called with the queue of the actor locked by the thread adding an event)
	const HSSXmlRpcEventMessage* eventMessage = dynamic_cast<const HSSXmlRpcEventMessage*>(&message);
	if (eventMessage)
	{
		NoteLost(eventMessage->GetAddress(), eventMessage->GetValueKey(), eventMessage->GetValue());
		pthread_mutex_lock(&m_lostMutex);
		m_droppedEvents++;
		pthread_mutex_unlock(&m_lostMutex);
	}
}

void HSSXmlRpcEventDispatcher::SendLostValues()
{
	//the current values of the maintenance channels whose events were lost (failed or dropped
	//from the full queue), unless a newer value was delivered meanwhile
	std::map<std::string, LostValue> lostValues;
	unsigned int droppedEvents = 0;
	pthread_mutex_lock(&m_lostMutex);
	lostValues.swap(m_lostValues);
	droppedEvents = m_droppedEvents;
	m_droppedEvents = 0;
	pthread_mutex_unlock(&m_lostMutex);
	if(droppedEvents > 0) {
		LOG(Logger::LOG_ERROR, "XmlRpcClient: %u events to %s were dropped, as its queue was full", droppedEvents, m_pClient->getURL().c_str());
	}
	if(lostValues.empty()) {
		return;
	}
	XmlRpcValue multicall;
	int index = 0;
	for (std::map<std::string, LostValue>::iterator it = lostValues.begin(); it != lostValues.end(); ++it, ++index)
	{
		XmlRpcValue params;
		params[0] = m_id;
		params[1] = it->second.address;
		params[2] = it->second.valueKey;
		params[3] = it->second.value;
		XmlRpcValue& call = multicall[index];
		call["methodName"] = "event";
		call["params"] = params;
	}
	XmlRpcValue result;
	XmlRpcValue params;
	params[0] = multicall;
	if(m_pClient->execute("system.multicall", params, result) && !m_pClient->isFault()) {
		LOG(Logger::LOG_WARNING, "XmlRpcClient: sent the current values of %d maintenance datapoints whose events were lost to %s again", index, m_pClient->getURL().c_str());
		return;
	}
	//(sent with the next delivery, unless a newer value is delivered before)
	pthread_mutex_lock(&m_lostMutex);
	for (std::map<std::string, LostValue>::iterator it = lostValues.begin(); it != lostValues.end(); ++it)
	{
		if(m_lostValues.find(it->first) == m_lostValues.end()) {
			m_lostValues[it->first] = it->second;
		}
	}
	pthread_mutex_unlock(&m_lostMutex);
}

void HSSXmlRpcEventDispatcher::Handle(list<ActorMessage*> const& messages)
{
	XmlRpcValue multicall;

	list<ActorMessage*>::const_iterator it;
	int index = 0;
	for (it = messages.begin(); it != messages.end(); it++, index++)
	{
		ActorMessage* message = *it;
		HSSXmlRpcEventMessage* eventMessage = dynamic_cast<HSSXmlRpcEventMessage*>(message);
		if (eventMessage)
		{
			XmlRpcValue params;
			params[0] = m_id;
			params[1] = eventMessage->GetAddress();
			params[2] = eventMessage->GetValueKey();
			params[3] = eventMessage->GetValue();

			XmlRpcValue& call = multicall[index];
			call["methodName"] = "event";
			call["params"] = params;
		}
	}

	if (index > 0)
	{
		LOG(Logger::LOG_DEBUG, "HSSXmlRpcEventDispatcher::Handle send %d events", index); 

		XmlRpcValue result;
		XmlRpcValue params;
		params[0] = multicall;
		bool executed = m_pClient->execute("system.multicall", params, result);
		if(!executed) {
			LOG(Logger::LOG_WARNING, "XmlRpc transport failed (first try), retrying...");
			executed = m_pClient->execute("system.multicall", params, result);
		}
		if(!executed)
		{
			LOG(Logger::LOG_ERROR, "XmlRpcClient error calling %s(%s) on %s:", "event", multicall.toText().c_str(), m_pClient->getURL().c_str());
			LOG(Logger::LOG_ERROR, "XmlRpc transport error");
			//the events of this call are lost: the values of the maintenance channels are sent
			//again after the next delivery
			for (it = messages.begin(); it != messages.end(); it++)
			{
				HSSXmlRpcEventMessage* eventMessage = dynamic_cast<HSSXmlRpcEventMessage*>(*it);
				if (eventMessage)
				{
					NoteLost(eventMessage->GetAddress(), eventMessage->GetValueKey(), eventMessage->GetValue());
				}
			}
			m_clientSendFailureCount++;
			if(m_clientSendFailureCount >= 10) {//10 chosen by dice
				m_clientUnreachable = true;
			}
		}
		else
		{
			if(m_pClient->isFault())
			{
				LOG(Logger::LOG_ERROR, "XmlRpcClient error calling %s(%s) on %s:", "event", multicall.toText().c_str(), m_pClient->getURL().c_str());
				LOG(Logger::LOG_ERROR, "XmlRpc fault: %s", result.toText().c_str());
			}
			else {
				m_clientSendFailureCount = 0;
			}
			//(also after a fault: the receiver got the events)
			for (it = messages.begin(); it != messages.end(); it++)
			{
				HSSXmlRpcEventMessage* eventMessage = dynamic_cast<HSSXmlRpcEventMessage*>(*it);
				if (eventMessage)
				{
					NoteDelivered(eventMessage->GetAddress(), eventMessage->GetValueKey());
				}
			}
			SendLostValues();
		}
		LOG(Logger::LOG_DEBUG, "HSSXmlRpcEventDispatcher::Handle send completed");
	}

}

const string& HSSXmlRpcEventDispatcher::GetUrl() const
{
	return m_url;
}

const string& HSSXmlRpcEventDispatcher::GetId() const
{
	return m_id;
}

bool HSSXmlRpcEventDispatcher::isClientUnreachable() const 
{
	return m_clientUnreachable;
}
