# DAA Algorithm Explanations & Pseudocode

This document covers the four Design and Analysis of Algorithms (DAA) techniques implemented in C++ (`cpp/`) and integrated into the **Smart Parking Management System**.

---

## 1. Divide and Conquer — Merge Sort (`cpp/merge_sort.cpp`)

### Purpose
Sorts incoming parking requests chronologically by vehicle arrival time so waiting requests can be processed in fair temporal order.

### How It Works
1. **Divide:** Split the array of `n` parking requests into two halves at `mid = left + (right - left) / 2`.
2. **Conquer:** Recursively apply Merge Sort on the left half `[left..mid]` and right half `[mid+1..right]`.
3. **Combine:** Merge the two sorted subarrays into a single sorted list using `<=` comparison on arrival timestamps (preserving stability for equal arrival times).

### Pseudocode
```text
MERGE_SORT(arr, left, right):
    if left >= right:
        return
    mid = left + (right - left) / 2
    MERGE_SORT(arr, left, mid)
    MERGE_SORT(arr, mid + 1, right)
    MERGE(arr, left, mid, right)

MERGE(arr, left, mid, right):
    n1 = mid - left + 1
    n2 = right - mid
    L[0..n1-1] = arr[left..mid]
    R[0..n2-1] = arr[mid+1..right]
    i = 0, j = 0, k = left
    while i < n1 and j < n2:
        if L[i].arrival_seconds <= R[j].arrival_seconds:
            arr[k++] = L[i++]
        else:
            arr[k++] = R[j++]
    while i < n1: arr[k++] = L[i++]
    while j < n2: arr[k++] = R[j++]
```

---

## 2. Greedy Algorithm — Nearest Available Parking Slot Allocation (`cpp/greedy_allocation.cpp`)

### Purpose
Immediately assigns the closest compatible, unreserved, available parking bay to an incoming vehicle upon entry.

### Greedy Choice Property
At every vehicle arrival, selecting the available compatible slot with the globally minimum `distance_from_entrance` minimizes immediate walking/driving distance without needing to inspect future arrivals.

### Pseudocode
```text
GREEDY_ALLOCATE(vehicle_type, slots, preference):
    best_slot = NULL
    min_distance = +INFINITY
    for each slot in slots:
        if slot.status != "Available" or slot.is_reserved == TRUE:
            continue
        if not IS_COMPATIBLE(vehicle_type, slot.slot_type):
            continue
        if preference != "" and slot.slot_id == preference:
            return slot
        if slot.distance_from_entrance < min_distance:
            min_distance = slot.distance_from_entrance
            best_slot = slot
    return best_slot
```

---

## 3. Dynamic Programming — 0/1 Knapsack (`cpp/knapsack.cpp`)

### Purpose
Acts as a planning and revenue-optimization simulation module: given `n` candidate parking requests (each requiring `weight[i]` slot-hours and yielding `revenue[i]`) and total planning capacity `W` slot-hours, finds the subset maximizing total revenue without exceeding `W`. Confirmed active parking allocations are never cancelled.

### Optimal Substructure & Recurrence
```text
DP[i][w] = max(DP[i-1][w], revenue[i-1] + DP[i-1][w - weight[i-1]])   if weight[i-1] <= w
DP[i][w] = DP[i-1][w]                                                 otherwise
```

### Pseudocode
```text
KNAPSACK_01(requests, n, W):
    initialize DP[0..n][0..W] = 0
    for i = 1 to n:
        wt = requests[i-1].required_capacity
        rev = requests[i-1].expected_revenue
        for w = 0 to W:
            if wt <= w:
                DP[i][w] = max(DP[i-1][w], rev + DP[i-1][w - wt])
            else:
                DP[i][w] = DP[i-1][w]

    // Backtrack DP table to recover selected requests
    w = W
    selected = []
    for i = n down to 1:
        if DP[i][w] != DP[i-1][w]:
            selected.append(requests[i-1])
            w = w - requests[i-1].required_capacity
    return DP[n][W], reverse(selected)
```

---

## 4. Backtracking — Constraint-Based Slot Assignment (`cpp/backtracking.cpp`)

### Purpose
Assigns a batch of incoming vehicles with heterogeneous constraints (vehicle category compatibility, optional maximum distance limit, occupied-slot avoidance, and reserved-bay protection) simultaneously. When a partial assignment leads to a conflict or dead end for a subsequent vehicle, the algorithm undoes (backtracks) previous choices and explores alternative branches.

### Pseudocode
```text
BACKTRACK_ASSIGN(v_idx, vehicles, slots, used, current):
    if v_idx == len(vehicles):
        record valid complete assignment
        return

    v = vehicles[v_idx]
    for s = 0 to len(slots) - 1:
        if VIOLATES_CONSTRAINT(v, slots[s], used[s]):
            log CONFLICT
            continue

        // Tentatively assign
        used[s] = TRUE
        current[v_idx] = s
        log ASSIGN

        BACKTRACK_ASSIGN(v_idx + 1, vehicles, slots, used, current)

        // Undo assignment (Backtrack)
        used[s] = FALSE
        current[v_idx] = -1
        log BACKTRACK
```
