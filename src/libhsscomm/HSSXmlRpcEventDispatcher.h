/*
* Copyright 2026 eQ-3 AG - All Rights Reserved.
* 
* Licensed under the HMSL 2 (the "License"). You may not use
* this file except in compliance with the License.  You can obtain a copy
* in the file HMSL.txt in the source distribution.
*/

#ifndef _LIBHSSCOMM_HSSXMLRPCEVENTDISPACHER_H_
#define _LIBHSSCOMM_HSSXMLRPCEVENTDISPACHER_H_

#include <string>
#include <map>
#include <vector>
#include <stdint.h>
#include <pthread.h>
#include <XmlRpc.h>
#include "Actor.h"

class HSSXmlRpcEventDispatcher: public virtual EQ3::Actor
{
public:
//	HSSXmlRpcEventDispatcher();
	HSSXmlRpcEventDispatcher(std::string const& url, std::string const& id);
	virtual ~HSSXmlRpcEventDispatcher();
	const std::string& GetUrl() const;
	const std::string& GetId() const;

	bool isClientUnreachable() const;
protected:
	virtual void Handle(list<EQ3::ActorMessage*> const& messages);
	virtual void Dropped(EQ3::ActorMessage const& message);
private:
	//! A value of a maintenance channel (address "<device>:0") whose event was lost.
	struct LostValue {
		std::string address;
		std::string valueKey;
		XmlRpc::XmlRpcValue value;
		uint64_t sequence; //!< HSSXmlRpcEventMessage::GetSequence() of its event
	};
	static bool IsMaintenanceValue(const std::string& address, const std::string& valueKey);
	static bool IsAccepted(XmlRpc::XmlRpcValue& result, int index);
	void NoteLost(const LostValue& lost);
	void NoteLost(const class HSSXmlRpcEventMessage& message);
	void NoteDelivered(const class HSSXmlRpcEventMessage& message);
	void NoteDelivered(const std::string& key, uint64_t sequence);
	void LogDroppedEvents();
	void SendLostValues();
	//! Latest lost value per "address|valueKey", sent again after the next delivery
	//! (the thread of the dispatcher, and the thread adding events for Dropped()).
	std::map<std::string, LostValue> m_lostValues;
	//! Highest sequence number of an accepted event per "address|valueKey" of a maintenance
	//! channel: an older lost value (e.g. enqueued after a newer one) is not sent again.
	std::map<std::string, uint64_t> m_deliveredSequences;
	unsigned int m_droppedEvents;
	pthread_mutex_t m_lostMutex;
	XmlRpc::XmlRpcClient* m_pClient;
	std::string m_url;
	std::string m_id;
	unsigned int m_clientSendFailureCount;
	bool m_clientUnreachable;
};

#endif
