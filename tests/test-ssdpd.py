#!/usr/bin/env python3
"""Tests for the answers of ssdpd to M-SEARCH requests (OpenCCU/OpenCCU#5009).

ssdpd is built with another port, and with a usleep() that reports the delay
instead of waiting, so that the delays can be checked without spending them.
"""

import os
import pathlib
import re
import shutil
import socket
import subprocess
import tempfile
import unittest

ROOT = pathlib.Path(__file__).resolve().parent.parent
CXX = os.environ.get("CXX", "c++")

# Included before the source. TEST_LATE=<ms> lets that time pass with every
# look at the clock: the time to send an answer has passed before it is sent.
TEST_HEADER = r"""
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <time.h>
#include <unistd.h>

static int test_usleep(uint64_t usec) {
  printf("usleep %llu\n", (unsigned long long)usec);
  fflush(stdout);
  return 0;
}

static int test_clock_gettime(clockid_t, struct timespec* ts) {
  static long now = 1000000;
  const char* late = getenv("TEST_LATE");
  now += late ? atol(late) : 0;
  ts->tv_sec = now / 1000;
  ts->tv_nsec = (now % 1000) * 1000000;
  return 0;
}

#define usleep test_usleep
#define clock_gettime test_clock_gettime
"""


def free_port():
    with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as sock:
        sock.bind(("", 0))
        return sock.getsockname()[1]


@unittest.skipUnless(shutil.which(CXX), "no C++ compiler")
class SsdpdTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.directory = tempfile.TemporaryDirectory()
        directory = pathlib.Path(cls.directory.name)
        (directory / "generated-ssdpd-version.h").write_text('#define SSDPD_VERSION "test"\n')
        (directory / "test.h").write_text(TEST_HEADER)
        cls.port = free_port()
        cls.binary = directory / "ssdpd"
        subprocess.run([CXX, "-Wall", "-Wextra", "-Werror", f"-DSSDP_PORT={cls.port}",
                        "-include", str(directory / "test.h"), "-I", str(directory),
                        "-o", str(cls.binary), str(ROOT / "src/ssdpd/ssdpd.cpp")], check=True)

    @classmethod
    def tearDownClass(cls):
        cls.directory.cleanup()

    def start(self, **env):
        # the errors (e.g. no network for the multicast messages) are not of interest
        self.output = tempfile.TemporaryFile()
        self.addCleanup(self.output.close)
        self.ssdpd = subprocess.Popen([self.binary], stdout=self.output, stderr=subprocess.DEVNULL,
                                      env={**os.environ, **env})
        self.addCleanup(self.end, self.ssdpd)
        self.client = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        self.addCleanup(self.client.close)
        self.client.settimeout(0.2)
        # answers once its socket is open
        for _ in range(50):
            if self.search("MX: 1\r\n"):
                self.client.settimeout(5)
                # stop() returns the delays from here on, not those of the messages sent at the start
                self.output_start = os.fstat(self.output.fileno()).st_size
                return
        self.fail("ssdpd does not answer")

    @staticmethod
    def end(ssdpd):
        ssdpd.kill()
        ssdpd.wait()

    def stop(self):
        """Ends ssdpd, returns the delays since start() in seconds, a delay of 0 is not reported."""
        self.end(self.ssdpd)
        self.output.seek(self.output_start)
        return [int(usec) / 1000000 for usec in re.findall(rb"usleep (\d+)", self.output.read())]

    def search(self, mx):
        self.client.sendto(('M-SEARCH * HTTP/1.1\r\nHOST: 239.255.255.250:1900\r\nMAN: "ssdp:discover"\r\n'
                            f"{mx}ST: upnp:rootdevice\r\n\r\n").encode(), ("127.0.0.1", self.port))
        try:
            return self.client.recv(2048).decode()
        except OSError:
            return ""

    def delays(self, mx):
        """The delays of 30 answers in seconds."""
        self.start()
        for _ in range(30):
            self.assertIn("ST: upnp:rootdevice", self.search(mx), f"no answer to {mx!r}")
        self.assertIsNone(self.ssdpd.poll(), "ssdpd ended")
        return self.stop()

    def test_mx_is_the_longest_delay(self):
        self.assertLessEqual(max(self.delays("MX: 1\r\n")), 1)
        delays = self.delays("MX: 3\r\n")
        self.assertLessEqual(max(delays), 3)
        self.assertGreater(max(delays), 1)

    def test_a_large_mx_is_limited(self):
        # 536870912 * 1000 is 0 as int, 2147484 * 1000 is negative
        for mx in ("6", "3600", "2147484", "536870912", "2147483647", "4294967297", "9" * 40):
            with self.subTest(mx=mx):
                delays = self.delays(f"MX: {mx}\r\n")
                self.assertLessEqual(max(delays), 5)
                self.assertGreater(max(delays), 1)

    def test_an_invalid_mx_is_one_second(self):
        for mx in ("MX: 0\r\n", "MX: -1\r\n", "MX: -536870912\r\n", "MX: abc\r\n", "MX:\r\n", ""):
            with self.subTest(mx=mx):
                self.assertLessEqual(max(self.delays(mx)), 1)

    def test_an_answer_that_is_late_is_sent_at_once(self):
        self.start(TEST_LATE="6000")
        for _ in range(5):
            self.assertTrue(self.search("MX: 5\r\n"))
        self.assertEqual(self.stop(), [])


if __name__ == "__main__":
    unittest.main()
