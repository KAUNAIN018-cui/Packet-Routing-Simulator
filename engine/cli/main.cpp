// Console front end: the original 6-option Packet Routing Simulator menu.
// Usage: netsim [nodeCount 2..10, default 5] [seed, default 1]
#include <cstdlib>
#include <iomanip>
#include <iostream>
#include <limits>
#include <stdexcept>
#include <string>

#include "simulator.hpp"

using namespace std;
using netsim::Simulator;

// Reads an int; re-prompts on bad input. Returns false on end of input.
static bool readInt(const string& prompt, int& value) {
    while (true) {
        cout << prompt;
        if (cin >> value) return true;
        if (cin.eof()) return false;
        cin.clear();
        cin.ignore(numeric_limits<streamsize>::max(), '\n');
        cout << "\n[!] Please enter a whole number.\n";
    }
}

static void displayNetworkTopology(const Simulator& sim) {
    int n = sim.nodeCount();
    cout << "\n=========== Network Topology (latency ms) ===========\n";
    cout << "       ";
    for (int i = 1; i <= n; i++) cout << setw(7) << ("Node" + to_string(i));
    cout << "\n";
    for (int i = 1; i <= n; i++) {
        cout << setw(7) << left << ("Node" + to_string(i)) << right;
        for (int j = 1; j <= n; j++) cout << setw(7) << sim.latency(i, j);
        cout << "\n";
    }
    cout << "=====================================================\n";
}

static void displayRoutingTable(const Simulator& sim) {
    cout << "\n=========== Routing Table ===========\n";
    for (int s = 1; s <= sim.nodeCount(); s++)
        for (int d = 1; d <= sim.nodeCount(); d++) {
            const netsim::Route& r = sim.route(s, d);
            cout << "From Node" << s << " to Node" << d << " -> ";
            if (r.latencyMs == netsim::NO_ROUTE) {
                cout << "no route\n";
                continue;
            }
            cout << "Latency: " << r.latencyMs << " ms, Path: ";
            for (size_t i = 0; i < r.path.size(); i++) cout << (i ? " -> " : "") << r.path[i];
            cout << "\n";
        }
    cout << "====================================\n";
}

static void displayQueue(const Simulator& sim) {
    auto packets = sim.queue();
    if (packets.empty()) {
        cout << "\n[!] Queue is empty. No packets to display.\n";
        return;
    }
    cout << "\n================== Current Queue ==================\n";
    cout << left << setw(10) << "Source" << setw(15) << "Destination" << setw(10) << "Size" << setw(10)
         << "Latency\n";
    cout << "--------------------------------------------------\n";
    for (const auto& pkt : packets)
        cout << left << setw(10) << pkt.source << setw(15) << pkt.destination << setw(10) << pkt.sizeKb << setw(10)
             << pkt.latencyMs << "\n";
    cout << right << "==================================================\n";
}

static void networkSimulation(Simulator& sim) {
    for (const auto& pkt : sim.run()) {
        cout << "\n[>] Processing Packet -> Source: " << pkt.source << ", Destination: " << pkt.destination
             << ", Size: " << pkt.sizeKb << "KB, Latency: " << pkt.latencyMs << "ms\n";
        cout << "[>] Sending packet from Node" << pkt.source << " to Node" << pkt.destination
             << " with latency of " << pkt.latencyMs << " ms.\n";
    }
    const auto& m = sim.metrics();
    if (m.totalPackets > 0) {
        cout << "\n[+] Routing Efficiency Metrics:\n";
        cout << "    Average Latency: " << fixed << setprecision(2) << m.averageLatencyMs() << " ms\n";
        cout << defaultfloat << "    Total Packets Routed: " << m.totalPackets << "\n";
        cout << "\n[+] Bottleneck Analysis:\n";
        for (int i = 0; i < sim.nodeCount(); ++i)
            cout << "    Node" << i + 1 << " handled " << m.nodeTraffic[i] << " packets.\n";
    }
}

int main(int argc, char** argv) {
    int nodes = argc > 1 ? atoi(argv[1]) : 5;
    unsigned long seed = argc > 2 ? strtoul(argv[2], nullptr, 10) : 1;
    try {
        Simulator sim(nodes, static_cast<uint32_t>(seed));
        const string range = "(1-" + to_string(sim.nodeCount()) + "): ";
        while (true) {
            cout << "\n============= Packet Routing Simulator =============";
            cout << "\n1. Display Network Topology";
            cout << "\n2. Display Routing Table";
            cout << "\n3. Enqueue Packet";
            cout << "\n4. Display Queue";
            cout << "\n5. Run Network Simulation";
            cout << "\n6. Exit";
            cout << "\n====================================================\n";
            int choice;
            if (!readInt("Enter your choice: ", choice)) return 0;
            switch (choice) {
                case 1: displayNetworkTopology(sim); break;
                case 2: displayRoutingTable(sim); break;
                case 3: {
                    int src, dest, size;
                    if (!readInt("\nEnter Source Node " + range, src) ||
                        !readInt("Enter Destination Node " + range, dest) ||
                        !readInt("Enter Data Size (in KB): ", size))
                        return 0;
                    string error = sim.enqueue(src, dest, size);
                    if (error.empty())
                        cout << "\n[+] Packet enqueued successfully!\n";
                    else
                        cout << "\n[!] " << error << ".\n";
                    break;
                }
                case 4: displayQueue(sim); break;
                case 5: networkSimulation(sim); break;
                case 6: cout << "\n[!] Exiting. Goodbye!\n"; return 0;
                default: cout << "\n[!] Invalid choice. Please try again.\n"; break;
            }
        }
    } catch (const invalid_argument& e) {
        cerr << "Error: " << e.what() << "\nUsage: netsim [nodeCount 2-10] [seed]\n";
        return 1;
    }
}
