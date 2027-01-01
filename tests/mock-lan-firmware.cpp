#include <LanDeviceUtils.h>

#include <cstdio>
#include <cstdlib>
#include <fstream>
#include <string>
#include <vector>

namespace {
const char* value(const char* name, const char* fallback) {
    const char* result = std::getenv(name);
    return result ? result : fallback;
}

void record(const std::string& event) {
    std::ofstream out(value("MOCK_GATEWAY_EVENTS", "/dev/null"), std::ios::app);
    out << event << '\n';
}

void populate(LDU::LanDevice& device, const char* version) {
    device.setSerialNumber(value("MOCK_GATEWAY_SERIAL", "ABC1234567"));
    device.setType("eQ3-HM-LGW-App");
    device.setFirmwareVersion(version);
    LDU::RuntimeIPConfiguration config;
    config.setIPAddress(value("MOCK_GATEWAY_IP", "192.0.2.1"));
    device.setRuntimeIPConfiguration(config);
}
}

bool LDU::LanDeviceUtils::searchDevicesByType(const std::vector<std::string>&, int, int,
                                              const std::string&, const std::string&,
                                              std::vector<LDU::LanDevice>& devices) {
    LDU::LanDevice device;
    populate(device, value("MOCK_GATEWAY_CURRENT", "1.0.0"));
    devices.push_back(device);
    return true;
}

bool LDU::LanDeviceUtils::searchDeviceBySerial(const std::string&, LDU::LanDevice& device) {
    populate(device, value("MOCK_GATEWAY_AFTER", "1.1.5"));
    return true;
}

bool LDU::LanDeviceUtils::searchDeviceByTypeAndSerial(const std::string type, const std::string& serial,
                                                      LDU::LanDevice& device) {
    if (type != "eQ3-HMW-LGW*" || serial != "ABC1234567") return false;
    if (std::string(value("MOCK_GATEWAY_MISSING", "0")) == "1") return false;
    populate(device, "1.0.0");
    device.setType(value("MOCK_GATEWAY_TYPE", "eQ3-HMW-LGW-App"));
    device.setProtocolType(std::string(value("MOCK_GATEWAY_PROTOCOL", "eq3")) == "lanif" ?
                           LDU::PROTOCOL_EQ3LANIFCFG : LDU::PROTOCOL_EQ3CONFIG);
    return true;
}

bool LDU::LanDeviceUtils::readRuntimeNetworkConfiguration(LDU::LanDevice&) {
    return std::string(value("MOCK_GATEWAY_RUNTIME_FAIL", "0")) != "1";
}
bool LDU::LanDeviceUtils::readNetworkConfiguration(LDU::LanDevice&) { return true; }

bool LDU::LanDeviceUtils::keyExchange(LDU::LanDevice&, unsigned char[], unsigned char) {
    record("key-exchange");
    const char* path = std::getenv("MOCK_GATEWAY_REMOVE_CONFIG");
    if (path && std::remove(path) != 0) {
        return false;
    }
    return true;
}

bool LDU::LanDeviceUtils::enterBootloader(LDU::LanDevice&) {
    record("bootloader");
    return true;
}

bool LDU::LanDeviceUtils::enterApplication(LDU::LanDevice&) {
    record("application");
    return true;
}

bool LDU::LanDeviceUtils::doFirmwareUpdate(LDU::LanDevice&, std::string filename) {
    record("firmware " + filename);
    return std::string(value("MOCK_GATEWAY_FAIL", "0")) != "1";
}
