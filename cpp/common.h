#ifndef SMART_PARKING_COMMON_H
#define SMART_PARKING_COMMON_H

#include <algorithm>
#include <cctype>
#include <chrono>
#include <cmath>
#include <iomanip>
#include <iostream>
#include <map>
#include <sstream>
#include <stdexcept>
#include <string>
#include <vector>

/**
 * Lightweight self-contained JSON value representation for standard C++17.
 * Avoids external dependencies so all DAA algorithms compile directly with g++.
 */
namespace spm {

enum class JsonType { Null, Bool, Number, String, Array, Object };

struct JsonValue {
    JsonType type = JsonType::Null;
    bool boolVal = false;
    double numVal = 0.0;
    std::string strVal;
    std::vector<JsonValue> arrVal;
    std::map<std::string, JsonValue> objVal;

    bool isNull() const { return type == JsonType::Null; }
    bool isBool() const { return type == JsonType::Bool; }
    bool isNumber() const { return type == JsonType::Number; }
    bool isString() const { return type == JsonType::String; }
    bool isArray() const { return type == JsonType::Array; }
    bool isObject() const { return type == JsonType::Object; }

    std::string asString(const std::string& fallback = "") const {
        if (type == JsonType::String) return strVal;
        if (type == JsonType::Number) {
            std::ostringstream oss;
            if (std::floor(numVal) == numVal) oss << static_cast<long long>(numVal);
            else oss << numVal;
            return oss.str();
        }
        return fallback;
    }

    double asDouble(double fallback = 0.0) const {
        if (type == JsonType::Number) return numVal;
        if (type == JsonType::String) {
            try { return std::stod(strVal); } catch (...) { return fallback; }
        }
        return fallback;
    }

    int asInt(int fallback = 0) const {
        return static_cast<int>(std::llround(asDouble(fallback)));
    }

    bool asBool(bool fallback = false) const {
        if (type == JsonType::Bool) return boolVal;
        if (type == JsonType::Number) return numVal != 0.0;
        if (type == JsonType::String) return (strVal == "true" || strVal == "1");
        return fallback;
    }

    bool has(const std::string& key) const {
        return type == JsonType::Object && objVal.find(key) != objVal.end();
    }

    const JsonValue& get(const std::string& key) const {
        static const JsonValue nullVal;
        if (type != JsonType::Object) return nullVal;
        auto it = objVal.find(key);
        return (it != objVal.end()) ? it->second : nullVal;
    }
};

class JsonParser {
public:
    explicit JsonParser(const std::string& src) : src_(src), pos_(0) {}

    JsonValue parse() {
        skipWhitespace();
        JsonValue val = parseValue();
        skipWhitespace();
        return val;
    }

private:
    const std::string& src_;
    size_t pos_;

    void skipWhitespace() {
        while (pos_ < src_.size() && std::isspace(static_cast<unsigned char>(src_[pos_]))) {
            ++pos_;
        }
    }

    char peek() const {
        return (pos_ < src_.size()) ? src_[pos_] : '\0';
    }

    char next() {
        return (pos_ < src_.size()) ? src_[pos_++] : '\0';
    }

    JsonValue parseValue() {
        skipWhitespace();
        char c = peek();
        if (c == '{') return parseObject();
        if (c == '[') return parseArray();
        if (c == '"') return parseString();
        if (c == 't' || c == 'f') return parseBool();
        if (c == 'n') return parseNull();
        if (c == '-' || std::isdigit(static_cast<unsigned char>(c))) return parseNumber();
        throw std::runtime_error(std::string("Unexpected character in JSON: ") + c);
    }

    JsonValue parseObject() {
        JsonValue obj;
        obj.type = JsonType::Object;
        next(); // '{'
        skipWhitespace();
        if (peek() == '}') {
            next();
            return obj;
        }
        while (pos_ < src_.size()) {
            skipWhitespace();
            JsonValue key = parseString();
            skipWhitespace();
            if (next() != ':') throw std::runtime_error("Expected ':' in JSON object");
            JsonValue val = parseValue();
            obj.objVal[key.strVal] = std::move(val);
            skipWhitespace();
            char c = next();
            if (c == '}') break;
            if (c != ',') throw std::runtime_error("Expected ',' or '}' in JSON object");
        }
        return obj;
    }

    JsonValue parseArray() {
        JsonValue arr;
        arr.type = JsonType::Array;
        next(); // '['
        skipWhitespace();
        if (peek() == ']') {
            next();
            return arr;
        }
        while (pos_ < src_.size()) {
            arr.arrVal.push_back(parseValue());
            skipWhitespace();
            char c = next();
            if (c == ']') break;
            if (c != ',') throw std::runtime_error("Expected ',' or ']' in JSON array");
        }
        return arr;
    }

    JsonValue parseString() {
        JsonValue str;
        str.type = JsonType::String;
        if (next() != '"') throw std::runtime_error("Expected '\"' for JSON string");
        while (pos_ < src_.size()) {
            char c = next();
            if (c == '"') break;
            if (c == '\\') {
                char esc = next();
                switch (esc) {
                    case '"': str.strVal += '"'; break;
                    case '\\': str.strVal += '\\'; break;
                    case '/': str.strVal += '/'; break;
                    case 'b': str.strVal += '\b'; break;
                    case 'f': str.strVal += '\f'; break;
                    case 'n': str.strVal += '\n'; break;
                    case 'r': str.strVal += '\r'; break;
                    case 't': str.strVal += '\t'; break;
                    default: str.strVal += esc; break;
                }
            } else {
                str.strVal += c;
            }
        }
        return str;
    }

    JsonValue parseBool() {
        JsonValue b;
        b.type = JsonType::Bool;
        if (src_.compare(pos_, 4, "true") == 0) {
            pos_ += 4;
            b.boolVal = true;
            return b;
        }
        if (src_.compare(pos_, 5, "false") == 0) {
            pos_ += 5;
            b.boolVal = false;
            return b;
        }
        throw std::runtime_error("Invalid boolean literal in JSON");
    }

    JsonValue parseNull() {
        if (src_.compare(pos_, 4, "null") == 0) {
            pos_ += 4;
            return JsonValue{};
        }
        throw std::runtime_error("Invalid null literal in JSON");
    }

    JsonValue parseNumber() {
        size_t start = pos_;
        if (peek() == '-') ++pos_;
        while (pos_ < src_.size() && (std::isdigit(static_cast<unsigned char>(src_[pos_])) ||
               src_[pos_] == '.' || src_[pos_] == 'e' || src_[pos_] == 'E' ||
               src_[pos_] == '+' || src_[pos_] == '-')) {
            if ((src_[pos_] == '+' || src_[pos_] == '-') &&
                src_[pos_ - 1] != 'e' && src_[pos_ - 1] != 'E') {
                break;
            }
            ++pos_;
        }
        JsonValue num;
        num.type = JsonType::Number;
        num.numVal = std::stod(src_.substr(start, pos_ - start));
        return num;
    }
};

inline std::string jsonEscape(const std::string& s) {
    std::ostringstream oss;
    oss << '"';
    for (unsigned char c : s) {
        switch (c) {
            case '"': oss << "\\\""; break;
            case '\\': oss << "\\\\"; break;
            case '\b': oss << "\\b"; break;
            case '\f': oss << "\\f"; break;
            case '\n': oss << "\\n"; break;
            case '\r': oss << "\\r"; break;
            case '\t': oss << "\\t"; break;
            default:
                if (c < 0x20) {
                    oss << "\\u" << std::hex << std::setw(4) << std::setfill('0') << static_cast<int>(c) << std::dec;
                } else {
                    oss << static_cast<char>(c);
                }
        }
    }
    oss << '"';
    return oss.str();
}

inline std::string readStdinAll() {
    std::ostringstream oss;
    oss << std::cin.rdbuf();
    return oss.str();
}

inline std::string normalizeType(const std::string& raw) {
    std::string low;
    for (char c : raw) {
        low += static_cast<char>(std::tolower(static_cast<unsigned char>(c)));
    }
    if (low == "car" || low == "4-wheeler" || low == "sedan" || low == "suv") return "Car";
    if (low == "bike" || low == "two-wheeler" || low == "2-wheeler" || low == "motorcycle") return "Bike";
    if (low == "ev" || low == "electric" || low == "electric vehicle") return "Electric Vehicle";
    return raw;
}

inline bool isVehicleSlotCompatible(const std::string& vehicleType, const std::string& slotType) {
    std::string v = normalizeType(vehicleType);
    std::string s = normalizeType(slotType);
    return v == s;
}

/**
 * Converts arrival time strings like "09:30", "09:30:15", or "2026-12-15T09:30:00"
 * into comparable seconds since start of day (or epoch fallback).
 */
inline long long parseArrivalSeconds(const std::string& t) {
    // Find HH:MM[:SS]
    size_t colon = t.find(':');
    if (colon == std::string::npos) {
        try {
            return std::stoll(t);
        } catch (...) {
            return 0;
        }
    }
    // Extract 2 digits before colon if possible (handles ISO datetime or HH:MM)
    size_t hStart = (colon >= 2 && std::isdigit(static_cast<unsigned char>(t[colon - 2])))
                        ? (colon - 2)
                        : ((colon >= 1 && std::isdigit(static_cast<unsigned char>(t[colon - 1]))) ? (colon - 1) : 0);
    int hh = 0, mm = 0, ss = 0;
    try {
        hh = std::stoi(t.substr(hStart, colon - hStart));
        size_t nextColon = t.find(':', colon + 1);
        if (nextColon != std::string::npos) {
            mm = std::stoi(t.substr(colon + 1, nextColon - colon - 1));
            ss = std::stoi(t.substr(nextColon + 1, 2));
        } else {
            mm = std::stoi(t.substr(colon + 1, 2));
        }
    } catch (...) {
        return 0;
    }
    // If ISO date prefix exists (YYYY-MM-DD), include day offset for multi-day sorting
    long long dayScore = 0;
    if (t.size() >= 10 && t[4] == '-' && t[7] == '-') {
        try {
            int yyyy = std::stoi(t.substr(0, 4));
            int mon = std::stoi(t.substr(5, 2));
            int dd = std::stoi(t.substr(8, 2));
            dayScore = static_cast<long long>(yyyy) * 372LL * 86400LL +
                       static_cast<long long>(mon) * 31LL * 86400LL +
                       static_cast<long long>(dd) * 86400LL;
        } catch (...) {
            dayScore = 0;
        }
    }
    return dayScore + static_cast<long long>(hh) * 3600LL + static_cast<long long>(mm) * 60LL + ss;
}

} // namespace spm

#endif // SMART_PARKING_COMMON_H
