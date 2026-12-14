/**
 * ============================================================================
 * ALGORITHM 2: GREEDY ALGORITHM - NEAREST AVAILABLE PARKING SLOT ALLOCATION
 * Purpose: Allocate the nearest suitable, unreserved, available parking slot
 *          to an incoming vehicle using a single greedy linear scan.
 *
 * PSEUDOCODE:
 *   GREEDY_ALLOCATE(vehicle_type, slots, preference):
 *     best_slot = NULL
 *     min_distance = +INFINITY
 *     for each slot in slots:
 *       if slot.status != "Available" or slot.is_reserved == TRUE:
 *         continue
 *       if not IS_COMPATIBLE(vehicle_type, slot.slot_type):
 *         continue
 *       // Greedy choice: locally optimal slot with minimum entrance distance
 *       if slot.distance_from_entrance < min_distance:
 *         min_distance = slot.distance_from_entrance
 *         best_slot = slot
 *     return best_slot
 *
 * COMPLEXITY ANALYSIS:
 *   Time Complexity:  O(n) where n is the total number of parking slots
 *                     (single linear pass evaluating each slot once).
 *   Space Complexity: O(1) auxiliary space (only tracks best index & min distance).
 * ============================================================================
 */

#include "common.h"
#include <limits>

struct ParkingSlot {
    std::string slotId;
    std::string slotType;
    int distance = 0;
    std::string status;
    bool isReserved = false;
};

int main() {
    try {
        std::string inputStr = spm::readStdinAll();
        if (inputStr.empty()) {
            std::cout << "{\"success\":false,\"error\":\"Empty input\"}\n";
            return 1;
        }

        spm::JsonValue root = spm::JsonParser(inputStr).parse();
        std::string vehicleType = spm::normalizeType(root.get("vehicle_type").asString("Car"));
        std::string preference = root.get("preference").asString("");
        const spm::JsonValue& slotsArr = root.get("slots");

        if (!slotsArr.isArray()) {
            std::cout << "{\"success\":false,\"error\":\"Expected 'slots' array\"}\n";
            return 1;
        }

        std::vector<ParkingSlot> slots;
        slots.reserve(slotsArr.arrVal.size());
        for (const auto& s : slotsArr.arrVal) {
            ParkingSlot ps;
            ps.slotId = s.get("slot_id").asString();
            ps.slotType = spm::normalizeType(s.get("slot_type").asString("Car"));
            ps.distance = s.get("distance_from_entrance").asInt(0);
            ps.status = s.get("status").asString("Available");
            ps.isReserved = s.get("is_reserved").asBool(false) || (ps.status == "Reserved");
            slots.push_back(ps);
        }

        auto tStart = std::chrono::high_resolution_clock::now();

        // O(1) auxiliary state for greedy selection
        int bestIdx = -1;
        int minDistance = std::numeric_limits<int>::max();
        int preferredBestIdx = -1;

        int availableCount = 0;
        int compatibleCount = 0;

        // O(n) linear pass over all parking slots
        for (int i = 0; i < static_cast<int>(slots.size()); ++i) {
            const auto& slot = slots[i];
            if (slot.status != "Available" || slot.isReserved) {
                continue;
            }
            ++availableCount;

            if (!spm::isVehicleSlotCompatible(vehicleType, slot.slotType)) {
                continue;
            }
            ++compatibleCount;

            // Optional explicit slot preference if available & compatible
            if (!preference.empty() && slot.slotId == preference) {
                preferredBestIdx = i;
            }

            // Greedy Criterion: pick slot with minimum distance from entrance
            if (slot.distance < minDistance) {
                minDistance = slot.distance;
                bestIdx = i;
            }
        }

        // If user explicitly requested a specific compatible available slot ID, honor it;
        // otherwise select the greedy minimum-distance slot.
        int chosenIdx = (preferredBestIdx != -1) ? preferredBestIdx : bestIdx;

        auto tEnd = std::chrono::high_resolution_clock::now();
        double execMs = std::chrono::duration<double, std::milli>(tEnd - tStart).count();

        std::cout << "{";
        std::cout << "\"success\":" << (chosenIdx != -1 ? "true" : "false") << ",";
        std::cout << "\"algorithm\":\"Nearest Available Slot Allocation (Greedy)\",";
        std::cout << "\"vehicle_type\":" << spm::jsonEscape(vehicleType) << ",";
        std::cout << "\"total_slots_scanned\":" << slots.size() << ",";
        std::cout << "\"available_slots_found\":" << availableCount << ",";
        std::cout << "\"compatible_available_slots\":" << compatibleCount << ",";
        std::cout << "\"execution_time_ms\":" << std::fixed << std::setprecision(4) << execMs << ",";
        std::cout << "\"time_complexity\":\"O(n)\",";
        std::cout << "\"space_complexity\":\"O(1)\",";

        if (chosenIdx != -1) {
            const auto& chosen = slots[chosenIdx];
            std::ostringstream reason;
            if (preferredBestIdx != -1) {
                reason << "Requested slot " << chosen.slotId << " (" << chosen.distance
                       << "m, " << chosen.slotType << ") is available and compatible.";
            } else {
                reason << "Scanned " << slots.size() << " slots in O(n) time; found "
                       << compatibleCount << " compatible available " << vehicleType
                       << " slot(s). Selected " << chosen.slotId
                       << " because it has the minimum entrance distance ("
                       << chosen.distance << "m).";
            }
            std::cout << "\"selected_slot\":{"
                      << "\"slot_id\":" << spm::jsonEscape(chosen.slotId) << ","
                      << "\"slot_type\":" << spm::jsonEscape(chosen.slotType) << ","
                      << "\"distance_from_entrance\":" << chosen.distance << ","
                      << "\"status\":" << spm::jsonEscape(chosen.status)
                      << "},";
            std::cout << "\"reason\":" << spm::jsonEscape(reason.str()) << ",";
        } else {
            std::ostringstream reason;
            reason << "Scanned " << slots.size() << " slots: no unreserved Available slot is compatible with "
                   << vehicleType << ".";
            std::cout << "\"selected_slot\":null,";
            std::cout << "\"reason\":" << spm::jsonEscape(reason.str()) << ",";
        }

        // Include evaluation summary for UI transparency
        std::cout << "\"evaluated_slots\":[";
        for (int i = 0; i < static_cast<int>(slots.size()); ++i) {
            if (i > 0) std::cout << ",";
            const auto& s = slots[i];
            std::string verdict;
            if (i == chosenIdx) verdict = "Selected (Nearest Compatible)";
            else if (s.isReserved || s.status == "Reserved") verdict = "Skipped (Reserved)";
            else if (s.status != "Available") verdict = "Skipped (Occupied)";
            else if (!spm::isVehicleSlotCompatible(vehicleType, s.slotType)) verdict = "Skipped (Incompatible Type)";
            else verdict = "Candidate (Greater Distance)";

            std::cout << "{"
                      << "\"slot_id\":" << spm::jsonEscape(s.slotId) << ","
                      << "\"slot_type\":" << spm::jsonEscape(s.slotType) << ","
                      << "\"distance_from_entrance\":" << s.distance << ","
                      << "\"status\":" << spm::jsonEscape(s.status) << ","
                      << "\"verdict\":" << spm::jsonEscape(verdict)
                      << "}";
        }
        std::cout << "]";
        std::cout << "}\n";
        return 0;
    } catch (const std::exception& ex) {
        std::cout << "{\"success\":false,\"error\":" << spm::jsonEscape(ex.what()) << "}\n";
        return 1;
    }
}
