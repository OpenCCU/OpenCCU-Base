#include <LGWPortWrapper.h>
#include <UnifiedLanCommController.h>

#include <fstream>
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
    return std::string(4096, 'x');
}

int main(int argc, char** argv)
{
    const bool statusTest = argc == 2 && std::string(argv[1]) == "status-test";
    const std::string first = statusTest ? "ABC1234567" : std::string(4096, 'a');
    const std::string second = statusTest ? "DEF1234567" : std::string(4096, 'b');
    LGWPortWrapper gateway;
    gateway.connect("192.0.2.1", 1000, "", first);
    gateway.connect("192.0.2.1", 1000, "", second);
    gateway.connect("192.0.2.1", 1000, "", "");
    const std::vector<std::string> expected = {first, second, ""};
    if(requestedSerials != expected) {
        return 1;
    }
    if(statusTest) {
        std::string firstStatus;
        std::string secondStatus;
        std::ifstream firstFile("/var/status/ABC1234567.connstat");
        std::ifstream secondFile("/var/status/DEF1234567.connstat");
        firstFile >> firstStatus;
        secondFile >> secondStatus;
        if(firstStatus != "NOT_CONNECTED" || secondStatus != "NOT_CONNECTED") {
            return 1;
        }
    }
    return 0;
}
