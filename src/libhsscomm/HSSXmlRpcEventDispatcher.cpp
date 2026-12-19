/*
* Copyright 2026 eQ-3 AG - All Rights Reserved.
* 
* Licensed under the HMSL 2 (the "License"). You may not use
* this file except in compliance with the License.  You can obtain a copy
* in the file HMSL.txt in the source distribution.
*/

#include <XmlRpc.h>
#include <vector>
#include <algorithm>

#include "HSSXmlRpcEventDispatcher.h"
#include "HSSXmlRpcEventMessage.h"
#include "Logger.h"


using namespace EQ3;
using namespace std;
using namespace XmlRpc;

//maximum number of lost values sent again with one call
#define MAX_LOST_VALUES_PER_CALL 50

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
	LogDroppedEvents();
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

bool HSSXmlRpcEventDispatcher::IsAccepted(XmlRpcValue& result, int index)
{
	//the result of a call of system.multicall is an array with the result of each call in an
	//array of one value, or the fault (a struct) of a call the receiver rejected
	return result.getType() == XmlRpcValue::TypeArray && index < result.size() && result[index].getType() == XmlRpcValue::TypeArray;
}

void HSSXmlRpcEventDispatcher::NoteLost(const LostValue& lost)
{
	const string key = lost.address + "|" + lost.valueKey;
	pthread_mutex_lock(&m_lostMutex);
	//an older value does not replace a newer one, e.g. the value of a call which failed after
	//a newer value was dropped from the queue while the call was waiting, and a value older
	//than one the receiver accepted is not sent again
	std::map<std::string, uint64_t>::const_iterator delivered = m_deliveredSequences.find(key);
	std::map<std::string, LostValue>::iterator found = m_lostValues.find(key);
	if((delivered == m_deliveredSequences.end() || delivered->second < lost.sequence)
		&& (found == m_lostValues.end() || found->second.sequence < lost.sequence)) {
		m_lostValues[key] = lost;
	}
	pthread_mutex_unlock(&m_lostMutex);
}

void HSSXmlRpcEventDispatcher::NoteLost(const HSSXmlRpcEventMessage& message)
{
	if(!IsMaintenanceValue(message.GetAddress(), message.GetValueKey())) {
		return;
	}
	LostValue lost;
	lost.address = message.GetAddress();
	lost.valueKey = message.GetValueKey();
	lost.value = message.GetValue();
	lost.sequence = message.GetSequence();
	NoteLost(lost);
}

void HSSXmlRpcEventDispatcher::NoteDelivered(const HSSXmlRpcEventMessage& message)
{
	if(!IsMaintenanceValue(message.GetAddress(), message.GetValueKey())) {
		return;
	}
	NoteDelivered(message.GetAddress() + "|" + message.GetValueKey(), message.GetSequence());
}

void HSSXmlRpcEventDispatcher::NoteDelivered(const string& key, uint64_t sequence)
{
	pthread_mutex_lock(&m_lostMutex);
	uint64_t& deliveredSequence = m_deliveredSequences[key];
	if(deliveredSequence < sequence) {
		deliveredSequence = sequence;
	}
	//a newer lost value stays, e.g. one dropped from the queue while this call was waiting
	std::map<std::string, LostValue>::iterator found = m_lostValues.find(key);
	if(found != m_lostValues.end() && found->second.sequence <= sequence) {
		m_lostValues.erase(found);
	}
	pthread_mutex_unlock(&m_lostMutex);
}

void HSSXmlRpcEventDispatcher::Dropped(ActorMessage const& message)
{
	//(called with the queue of the actor locked by the thread adding an event)
	const HSSXmlRpcEventMessage* eventMessage = dynamic_cast<const HSSXmlRpcEventMessage*>(&message);
	if (eventMessage)
	{
		NoteLost(*eventMessage);
		pthread_mutex_lock(&m_lostMutex);
		m_droppedEvents++;
		pthread_mutex_unlock(&m_lostMutex);
	}
}

void HSSXmlRpcEventDispatcher::LogDroppedEvents()
{
	pthread_mutex_lock(&m_lostMutex);
	const unsigned int droppedEvents = m_droppedEvents;
	m_droppedEvents = 0;
	pthread_mutex_unlock(&m_lostMutex);
	if(droppedEvents > 0) {
		LOG(Logger::LOG_ERROR, "XmlRpcClient: %u events to %s were dropped, as its queue was full", droppedEvents, m_url.c_str());
	}
}

void HSSXmlRpcEventDispatcher::SendLostValues()
{
	//the current values of the maintenance channels whose events were lost (failed or dropped
	//from the full queue), unless a newer value was delivered meanwhile; at most
	//MAX_LOST_VALUES_PER_CALL with each delivery, so that the live events are not held up
	LogDroppedEvents();
	std::vector<LostValue> lostValues;
	size_t remaining = 0;
	pthread_mutex_lock(&m_lostMutex);
	//(the oldest ones first: values lost again and again must not hold back the others)
	std::vector<std::pair<uint64_t, std::string> > byAge;
	for (std::map<std::string, LostValue>::const_iterator it = m_lostValues.begin(); it != m_lostValues.end(); ++it)
	{
		byAge.push_back(std::make_pair(it->second.sequence, it->first));
	}
	std::sort(byAge.begin(), byAge.end());
	for (size_t i = 0; i < byAge.size() && lostValues.size() < MAX_LOST_VALUES_PER_CALL; ++i)
	{
		std::map<std::string, LostValue>::iterator found = m_lostValues.find(byAge[i].second);
		lostValues.push_back(found->second);
		m_lostValues.erase(found);
	}
	remaining = m_lostValues.size();
	pthread_mutex_unlock(&m_lostMutex);
	if(lostValues.empty()) {
		return;
	}
	XmlRpcValue multicall;
	for (size_t i = 0; i < lostValues.size(); ++i)
	{
		XmlRpcValue params;
		params[0] = m_id;
		params[1] = lostValues[i].address;
		params[2] = lostValues[i].valueKey;
		params[3] = lostValues[i].value;
		XmlRpcValue& call = multicall[(int)i];
		call["methodName"] = "event";
		call["params"] = params;
	}
	XmlRpcValue result;
	XmlRpcValue params;
	params[0] = multicall;
	const bool executed = m_pClient->execute("system.multicall", params, result);
	if(!executed || m_pClient->isFault()) {
		LOG(Logger::LOG_ERROR, "XmlRpcClient: could not send the current values of %u maintenance datapoints whose events were lost to %s, retrying with the next delivery", (unsigned int)lostValues.size(), m_url.c_str());
		//(kept unless a newer value was noted meanwhile)
		//(a failed resend does not count as a failed call of the receiver, which removes it after
		//10 of them: only the ordinary calls decide on that, as before)
		for (size_t i = 0; i < lostValues.size(); ++i)
		{
			NoteLost(lostValues[i]);
		}
		return;
	}
	//(a value the receiver rejected is not sent again and again, as the events of an
	//ordinary call it rejects; an accepted one is delivered, so that a value older than it,
	//e.g. lost while it was resent, is not sent again)
	unsigned int rejected = 0;
	for (size_t i = 0; i < lostValues.size(); ++i)
	{
		if(IsAccepted(result, (int)i)) {
			NoteDelivered(lostValues[i].address + "|" + lostValues[i].valueKey, lostValues[i].sequence);
		}
		else {
			rejected++;
		}
	}
	LOG(Logger::LOG_WARNING, "XmlRpcClient: sent the current values of %u maintenance datapoints whose events were lost to %s again (%u rejected, %u left for the next delivery)", (unsigned int)lostValues.size(), m_url.c_str(), rejected, (unsigned int)remaining);
}

void HSSXmlRpcEventDispatcher::Handle(list<ActorMessage*> const& messages)
{
	XmlRpcValue multicall;
	//(the events of the calls of the multicall, in their order)
	std::vector<const HSSXmlRpcEventMessage*> events;

	list<ActorMessage*>::const_iterator it;
	for (it = messages.begin(); it != messages.end(); it++)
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

			XmlRpcValue& call = multicall[(int)events.size()];
			call["methodName"] = "event";
			call["params"] = params;
			events.push_back(eventMessage);
		}
	}

	if (!events.empty())
	{
		LOG(Logger::LOG_DEBUG, "HSSXmlRpcEventDispatcher::Handle send %d events", (int)events.size()); 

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
			for (size_t i = 0; i < events.size(); ++i)
			{
				NoteLost(*events[i]);
			}
			LogDroppedEvents();
			m_clientSendFailureCount++;
			if(m_clientSendFailureCount >= 10) {//10 chosen by dice
				m_clientUnreachable = true;
			}
		}
		else if(m_pClient->isFault())
		{
			//(the receiver rejected the whole call: as before its events are not sent again,
			//and the values lost before are kept for the next delivery)
			LOG(Logger::LOG_ERROR, "XmlRpcClient error calling %s(%s) on %s:", "event", multicall.toText().c_str(), m_pClient->getURL().c_str());
			LOG(Logger::LOG_ERROR, "XmlRpc fault: %s", result.toText().c_str());
		}
		else
		{
			m_clientSendFailureCount = 0;
			//(only an event the receiver accepted replaces a value lost before, and the lost values
			//are only sent again once it accepted an event, not while it rejects all of them)
			bool accepted = false;
			for (size_t i = 0; i < events.size(); ++i)
			{
				if(IsAccepted(result, (int)i)) {
					NoteDelivered(*events[i]);
					accepted = true;
				}
			}
			if(accepted) {
				SendLostValues();
			}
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
