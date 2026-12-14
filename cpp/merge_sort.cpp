/**
 * ============================================================================
 * ALGORITHM 1: DIVIDE AND CONQUER - MERGE SORT
 * Purpose: Sort incoming parking requests chronologically by arrival time.
 *
 * PSEUDOCODE:
 *   MERGE_SORT(arr, left, right):
 *     if left >= right:
 *       return
 *     mid = left + (right - left) / 2
 *     MERGE_SORT(arr, left, mid)          // Conquer left half
 *     MERGE_SORT(arr, mid + 1, right)     // Conquer right half
 *     MERGE(arr, left, mid, right)        // Combine sorted halves
 *
 *   MERGE(arr, left, mid, right):
 *     L = arr[left .. mid]
 *     R = arr[mid+1 .. right]
 *     i = 0, j = 0, k = left
 *     while i < len(L) and j < len(R):
 *       if L[i].arrival_key <= R[j].arrival_key:
 *         arr[k++] = L[i++]
 *       else:
 *         arr[k++] = R[j++]
 *     copy remaining elements of L and R into arr
 *
 * COMPLEXITY ANALYSIS:
 *   Time Complexity:  O(n log n) in Best, Average, and Worst cases.
 *                     Recurrence: T(n) = 2T(n/2) + O(n) => O(n log n).
 *   Space Complexity: O(n) auxiliary space for temporary L and R arrays.
 *   Stability:        Stable (preserves relative order of equal arrival times).
 * ============================================================================
 */

#include "common.h"

struct ParkingRequest {
    std::string requestId;
    std::string vehicleId;
    std::string vehicleType;
    std::string arrivalTime;
    int expectedDuration = 1;
    long long arrivalKey = 0;
};

struct SortMetrics {
    long long comparisons = 0;
    long long mergeSteps = 0;
    int maxRecursionDepth = 0;
};

void merge(std::vector<ParkingRequest>& arr, int left, int mid, int right, SortMetrics& metrics) {
    int n1 = mid - left + 1;
    int n2 = right - mid;

    // Create temporary left and right subarrays -> O(n) auxiliary space
    std::vector<ParkingRequest> L(n1);
    std::vector<ParkingRequest> R(n2);

    for (int i = 0; i < n1; ++i) L[i] = arr[left + i];
    for (int j = 0; j < n2; ++j) R[j] = arr[mid + 1 + j];

    int i = 0, j = 0, k = left;
    while (i < n1 && j < n2) {
        ++metrics.comparisons;
        // <= ensures stability for identical arrival timestamps
        if (L[i].arrivalKey <= R[j].arrivalKey) {
            arr[k++] = L[i++];
        } else {
            arr[k++] = R[j++];
        }
    }

    while (i < n1) arr[k++] = L[i++];
    while (j < n2) arr[k++] = R[j++];
    ++metrics.mergeSteps;
}

void mergeSort(std::vector<ParkingRequest>& arr, int left, int right, int depth, SortMetrics& metrics) {
    if (depth > metrics.maxRecursionDepth) {
        metrics.maxRecursionDepth = depth;
    }
    // Base case: subarray of size 0 or 1 is already sorted
    if (left >= right) {
        return;
    }

    // Divide: find midpoint without integer overflow
    int mid = left + (right - left) / 2;

    // Conquer: recursively sort left and right halves
    mergeSort(arr, left, mid, depth + 1, metrics);
    mergeSort(arr, mid + 1, right, depth + 1, metrics);

    // Combine: merge the two sorted halves
    merge(arr, left, mid, right, metrics);
}

void printRequestJson(std::ostream& os, const ParkingRequest& r) {
    os << "{"
       << "\"request_id\":" << spm::jsonEscape(r.requestId) << ","
       << "\"vehicle_id\":" << spm::jsonEscape(r.vehicleId) << ","
       << "\"vehicle_type\":" << spm::jsonEscape(r.vehicleType) << ","
       << "\"arrival_time\":" << spm::jsonEscape(r.arrivalTime) << ","
       << "\"expected_duration\":" << r.expectedDuration << ","
       << "\"arrival_seconds\":" << r.arrivalKey
       << "}";
}

int main() {
    try {
        std::string inputStr = spm::readStdinAll();
        if (inputStr.empty()) {
            std::cout << "{\"success\":false,\"error\":\"Empty input\"}\n";
            return 1;
        }

        spm::JsonValue root = spm::JsonParser(inputStr).parse();
        const spm::JsonValue& reqArr = root.get("requests");
        if (!reqArr.isArray()) {
            std::cout << "{\"success\":false,\"error\":\"Expected 'requests' array\"}\n";
            return 1;
        }

        std::vector<ParkingRequest> original;
        original.reserve(reqArr.arrVal.size());

        for (size_t idx = 0; idx < reqArr.arrVal.size(); ++idx) {
            const auto& item = reqArr.arrVal[idx];
            ParkingRequest req;
            req.requestId = item.has("request_id") ? item.get("request_id").asString() : ("REQ-" + std::to_string(idx + 1));
            req.vehicleId = item.has("vehicle_id") ? item.get("vehicle_id").asString() : ("VEH-" + std::to_string(idx + 1));
            req.vehicleType = spm::normalizeType(item.has("vehicle_type") ? item.get("vehicle_type").asString("Car") : "Car");
            req.arrivalTime = item.get("arrival_time").asString("00:00");
            req.expectedDuration = std::max(1, item.get("expected_duration").asInt(1));
            req.arrivalKey = spm::parseArrivalSeconds(req.arrivalTime);
            original.push_back(req);
        }

        std::vector<ParkingRequest> sorted = original;
        SortMetrics metrics;

        auto tStart = std::chrono::high_resolution_clock::now();
        if (!sorted.empty()) {
            mergeSort(sorted, 0, static_cast<int>(sorted.size()) - 1, 1, metrics);
        }
        auto tEnd = std::chrono::high_resolution_clock::now();
        double execMs = std::chrono::duration<double, std::milli>(tEnd - tStart).count();

        std::cout << "{";
        std::cout << "\"success\":true,";
        std::cout << "\"algorithm\":\"Merge Sort (Divide and Conquer)\",";
        std::cout << "\"requests_processed\":" << sorted.size() << ",";
        std::cout << "\"comparisons\":" << metrics.comparisons << ",";
        std::cout << "\"merge_operations\":" << metrics.mergeSteps << ",";
        std::cout << "\"max_recursion_depth\":" << metrics.maxRecursionDepth << ",";
        std::cout << "\"execution_time_ms\":" << std::fixed << std::setprecision(4) << execMs << ",";
        std::cout << "\"time_complexity\":\"O(n log n)\",";
        std::cout << "\"space_complexity\":\"O(n)\",";

        std::cout << "\"original_requests\":[";
        for (size_t i = 0; i < original.size(); ++i) {
            if (i > 0) std::cout << ",";
            printRequestJson(std::cout, original[i]);
        }
        std::cout << "],";

        std::cout << "\"sorted_requests\":[";
        for (size_t i = 0; i < sorted.size(); ++i) {
            if (i > 0) std::cout << ",";
            printRequestJson(std::cout, sorted[i]);
        }
        std::cout << "]";
        std::cout << "}\n";
        return 0;
    } catch (const std::exception& ex) {
        std::cout << "{\"success\":false,\"error\":" << spm::jsonEscape(ex.what()) << "}\n";
        return 1;
    }
}
