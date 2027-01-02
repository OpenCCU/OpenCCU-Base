#include <LanDeviceUtils.h>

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
    config.setIPAddress("192.0.2.1");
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

bool LDU::LanDeviceUtils::readRuntimeNetworkConfiguration(LDU::LanDevice&) { return true; }
bool LDU::LanDeviceUtils::readNetworkConfiguration(LDU::LanDevice&) { return true; }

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
