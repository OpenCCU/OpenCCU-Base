#include <LGWPortWrapper.h>
#include <UnifiedLanCommController.h>

#include <fstream>
#include <iostream>
#include <string>
#include <vector>

namespace {
std::vector<std::string> requestedSerials;
}

bool ulc::UnifiedLanCommController::connect()
{
    requestedSerials.push_back(desiredSerial);
    return false;
}

std::string ulc::UnifiedLanCommController::getSerial()
{
    return "XYZ1234567";
}

int main()
{
    const std::string first = "ABC1234567";
    const std::string second = "DEF1234567";
    LGWPortWrapper gateway;
    gateway.connect("192.0.2.1", 1000, "", first);
    gateway.connect("192.0.2.1", 1000, "", second);
    gateway.connect("192.0.2.1", 1000, "", "");
    const std::vector<std::string> expected = {first, second, ""};
    if(requestedSerials != expected) {
        std::cerr << "Connection attempts did not use the requested serials\n";
        return 1;
    }
    for(const std::string& serial : {first, second}) {
        const std::string path = "status/" + serial + ".connstat";
        std::ifstream file(path.c_str());
        std::string status;
        if(!(file >> status) || status != "NOT_CONNECTED") {
            std::cerr << "Expected NOT_CONNECTED in " << path << '\n';
            return 1;
        }
    }
    return 0;
}
