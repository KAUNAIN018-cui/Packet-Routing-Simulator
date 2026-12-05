#include <iostream>
#include <iomanip>
#include <string>
#include <queue>
#include <vector>        // <-- Added for std::vector
#include <functional>    // <-- Added for std::greater
#include <limits>
#include <map>
using namespace std;

#define MAX_NODES 5
#define MAX_QUEUE_SIZE 10

// Packet structure
struct Packet {
    int source;
    int destination;
    int data_size;
    int latency;

    Packet(int src, int dest, int size, int lat)
        : source(src), destination(dest), data_size(size), latency(lat) {}

    bool operator>(const Packet& other) const {
        return latency > other.latency;
    }
};

// Adjacency Matrix for Mesh Topology
int network_topology[MAX_NODES][MAX_NODES] = {0};
int latencies[MAX_NODES][MAX_NODES] = {0};

// Packet queue: Priority queue based on latency
priority_queue<Packet, vector<Packet>, greater<Packet>> packetQueue;

// Routing Table
map<int, map<int, int>> routing_table;

// Metrics
int total_packets_routed = 0;
int total_latency = 0;
int node_traffic[MAX_NODES] = {0};

// Binary Heap Methods
void heapify(int heap[], int n, int i, int dist[]) {
    int smallest = i;
    int left = 2 * i + 1;
    int right = 2 * i + 2;

    if (left < n && dist[heap[left]] < dist[heap[smallest]]) {
        smallest = left;
    }
    if (right < n && dist[heap[right]] < dist[heap[smallest]]) {
        smallest = right;
    }
    if (smallest != i) {
        swap(heap[i], heap[smallest]);
        heapify(heap, n, smallest, dist);
    }
}

int extractMin(int heap[], int& n, int dist[]) {
    if (n <= 0) return -1;
    if (n == 1) return heap[--n];
    int root = heap[0];
    heap[0] = heap[--n];
    heapify(heap, n, 0, dist);
    return root;
}

void insertHeap(int heap[], int& n, int node, int dist[]) {
    heap[n] = node;
    int i = n++;
    while (i != 0 && dist[heap[(i - 1) / 2]] > dist[heap[i]]) {
        swap(heap[i], heap[(i - 1) / 2]);
        i = (i - 1) / 2;
    }
}

// Setup Mesh Topology
void setupMeshTopology() {
    for (int i = 0; i < MAX_NODES; ++i) {
        for (int j = i + 1; j < MAX_NODES; ++j) {
            network_topology[i][j] = network_topology[j][i] = 1;
            int latency = rand() % 100 + 1;
            latencies[i][j] = latencies[j][i] = latency;
        }
    }
}

// Compute Routing Table
void computeRoutingTable() {
    for (int src = 0; src < MAX_NODES; ++src) {
        int dist[MAX_NODES];
        bool visited[MAX_NODES] = {false};
        int heap[MAX_NODES], heapSize = 0;

        for (int i = 0; i < MAX_NODES; ++i)
            dist[i] = numeric_limits<int>::max();
        dist[src] = 0;
        insertHeap(heap, heapSize, src, dist);

        while (heapSize > 0) {
            int u = extractMin(heap, heapSize, dist);
            visited[u] = true;
            for (int v = 0; v < MAX_NODES; ++v) {
                if (!visited[v] && network_topology[u][v] &&
                    dist[u] != numeric_limits<int>::max() &&
                    dist[u] + latencies[u][v] < dist[v]) {
                    dist[v] = dist[u] + latencies[u][v];
                    insertHeap(heap, heapSize, v, dist);
                }
            }
        }

        for (int dest = 0; dest < MAX_NODES; ++dest) {
            routing_table[src + 1][dest + 1] = dist[dest];
        }
    }
}

void displayNetworkTopology() {
    cout << "\n=========== Network Topology ===========\n";
    cout << "   ";
    for (int i = 0; i < MAX_NODES; i++) cout << "Node" << i + 1 << " ";
    cout << "\n---------------------------------------------\n";
    for (int i = 0; i < MAX_NODES; i++) {
        cout << "Node" << i + 1 << " ";
        for (int j = 0; j < MAX_NODES; j++) {
            cout << setw(5) << network_topology[i][j] << " ";
        }
        cout << "\n";
    }
    cout << "===============================================\n";
}

void displayRoutingTable() {
    cout << "\n=========== Routing Table ===========\n";
    for (const auto& src : routing_table) {
        for (const auto& dest : src.second) {
            cout << "From Node" << src.first << " to Node" << dest.first
                 << " -> Latency: " << dest.second << " ms\n";
        }
    }
    cout << "====================================\n";
}

void displayQueue() {
    if (packetQueue.empty()) {
        cout << "\n[!] Queue is empty. No packets to display.\n";
        return;
    }

    cout << "\n================== Current Queue ==================\n";
    cout << left << setw(10) << "Source"
         << setw(15) << "Destination"
         << setw(10) << "Size"
         << setw(10) << "Latency\n";
    cout << "--------------------------------------------------\n";

    priority_queue<Packet, vector<Packet>, greater<Packet>> tempQueue = packetQueue;
    while (!tempQueue.empty()) {
        Packet pkt = tempQueue.top();
        cout << left << setw(10) << pkt.source
             << setw(15) << pkt.destination
             << setw(10) << pkt.data_size
             << setw(10) << pkt.latency << "\n";
        tempQueue.pop();
    }
    cout << "==================================================\n";
}

void networkSimulation() {
    while (!packetQueue.empty()) {
        Packet pkt = packetQueue.top();
        packetQueue.pop();

        total_packets_routed++;
        total_latency += pkt.latency;
        node_traffic[pkt.source - 1]++;
        node_traffic[pkt.destination - 1]++;

        cout << "\n[>] Processing Packet -> Source: " << pkt.source
             << ", Destination: " << pkt.destination
             << ", Size: " << pkt.data_size
             << "KB, Latency: " << pkt.latency << "ms\n";
        cout << "[>] Sending packet from Node" << pkt.source
             << " to Node" << pkt.destination << " with latency of "
             << pkt.latency << " ms.\n";
    }

    if (total_packets_routed > 0) {
        cout << "\n[+] Routing Efficiency Metrics:\n";
        cout << "    Average Latency: " << (total_latency / total_packets_routed) << " ms\n";
        cout << "    Total Packets Routed: " << total_packets_routed << "\n";
        cout << "\n[+] Bottleneck Analysis:\n";
        for (int i = 0; i < MAX_NODES; ++i) {
            cout << "    Node" << i + 1 << " handled " << node_traffic[i] << " packets.\n";
        }
    }
}

void mainMenu() {
    while (true) {
        cout << "\n============= Packet Routing Simulator =============";
        cout << "\n1. Display Network Topology";
        cout << "\n2. Display Routing Table";
        cout << "\n3. Enqueue Packet";
        cout << "\n4. Display Queue";
        cout << "\n5. Run Network Simulation";
        cout << "\n6. Exit";
        cout << "\n====================================================";
        cout << "\nEnter your choice: ";

        int choice;
        cin >> choice;

        switch (choice) {
            case 1: displayNetworkTopology(); break;
            case 2: displayRoutingTable(); break;
            case 3: {
                int src, dest, size;
                cout << "\nEnter Source Node (1-" << MAX_NODES << "): ";
                cin >> src;
                cout << "Enter Destination Node (1-" << MAX_NODES << "): ";
                cin >> dest;
                cout << "Enter Data Size (in KB): ";
                cin >> size;

                if (routing_table[src][dest] == numeric_limits<int>::max()) {
                    cout << "\n[!] No route exists between Node" << src << " and Node" << dest << ".\n";
                    break;
                }
                int latency = routing_table[src][dest];
                packetQueue.push(Packet(src, dest, size, latency));
                cout << "\n[+] Packet enqueued successfully!\n";
                break;
            }
            case 4: displayQueue(); break;
            case 5: networkSimulation(); break;
            case 6: cout << "\n[!] Exiting. Goodbye!\n"; return;
            default: cout << "\n[!] Invalid choice. Please try again.\n"; break;
        }
    }
}

int main() {
    setupMeshTopology();
    computeRoutingTable();
    mainMenu();
    return 0;
}

