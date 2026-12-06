#pragma once

#include <cctype>
#include <cstdlib>
#include <fstream>
#include <map>
#include <sstream>
#include <stdexcept>
#include <string>
#include <vector>

namespace ray::json {

struct Value {
    enum class Type { Null, Bool, Number, String, Array, Object };
    Type type = Type::Null;
    bool bval = false;
    double nval = 0.0;
    std::string sval;
    std::vector<Value> aval;
    std::map<std::string, Value> oval;

    bool isNull() const { return type == Type::Null; }
    bool isBool() const { return type == Type::Bool; }
    bool isNumber() const { return type == Type::Number; }
    bool isString() const { return type == Type::String; }
    bool isArray() const { return type == Type::Array; }
    bool isObject() const { return type == Type::Object; }

    bool has(const std::string& k) const {
        return type == Type::Object && oval.find(k) != oval.end();
    }

    const Value& at(const std::string& k) const {
        auto it = oval.find(k);
        if (it == oval.end()) throw std::runtime_error("Missing JSON key: " + k);
        return it->second;
    }

    float num(const std::string& k, float def = 0.0f) const {
        if (!has(k)) return def;
        return static_cast<float>(oval.at(k).nval);
    }

    int integer(const std::string& k, int def = 0) const {
        if (!has(k)) return def;
        return static_cast<int>(oval.at(k).nval);
    }

    bool boolean(const std::string& k, bool def = false) const {
        if (!has(k)) return def;
        return oval.at(k).bval;
    }

    std::string str(const std::string& k, const std::string& def = "") const {
        if (!has(k)) return def;
        return oval.at(k).sval;
    }
};

class Parser {
    const std::string& s;
    size_t pos = 0;

    void skipWs() {
        while (pos < s.size()) {
            if (std::isspace(static_cast<unsigned char>(s[pos]))) {
                ++pos;
            } else if (pos + 1 < s.size() && s[pos] == '/' && s[pos + 1] == '/') {
                while (pos < s.size() && s[pos] != '\n') ++pos;
            } else {
                break;
            }
        }
    }

    char peek() {
        skipWs();
        if (pos >= s.size()) throw std::runtime_error("Unexpected EOF in JSON");
        return s[pos];
    }

    void expect(char c) {
        if (peek() != c) {
            throw std::runtime_error(std::string("Expected '") + c + "' in JSON at offset " + std::to_string(pos));
        }
        ++pos;
    }

    std::string parseString() {
        expect('"');
        std::string out;
        while (pos < s.size()) {
            char c = s[pos++];
            if (c == '"') return out;
            if (c == '\\') {
                if (pos >= s.size()) throw std::runtime_error("Unterminated escape");
                char e = s[pos++];
                switch (e) {
                    case '"': out.push_back('"'); break;
                    case '\\': out.push_back('\\'); break;
                    case '/': out.push_back('/'); break;
                    case 'n': out.push_back('\n'); break;
                    case 'r': out.push_back('\r'); break;
                    case 't': out.push_back('\t'); break;
                    default: out.push_back(e); break;
                }
            } else {
                out.push_back(c);
            }
        }
        throw std::runtime_error("Unterminated JSON string");
    }

    Value parseNumber() {
        skipWs();
        size_t start = pos;
        if (s[pos] == '-') ++pos;
        while (pos < s.size() && std::isdigit(static_cast<unsigned char>(s[pos]))) ++pos;
        if (pos < s.size() && s[pos] == '.') {
            ++pos;
            while (pos < s.size() && std::isdigit(static_cast<unsigned char>(s[pos]))) ++pos;
        }
        if (pos < s.size() && (s[pos] == 'e' || s[pos] == 'E')) {
            ++pos;
            if (pos < s.size() && (s[pos] == '+' || s[pos] == '-')) ++pos;
            while (pos < s.size() && std::isdigit(static_cast<unsigned char>(s[pos]))) ++pos;
        }
        Value v;
        v.type = Value::Type::Number;
        v.nval = std::strtod(s.c_str() + start, nullptr);
        return v;
    }

    Value parseArray() {
        expect('[');
        Value v;
        v.type = Value::Type::Array;
        if (peek() == ']') { ++pos; return v; }
        while (true) {
            v.aval.push_back(parseValue());
            char c = peek();
            if (c == ']') { ++pos; break; }
            expect(',');
        }
        return v;
    }

    Value parseObject() {
        expect('{');
        Value v;
        v.type = Value::Type::Object;
        if (peek() == '}') { ++pos; return v; }
        while (true) {
            std::string key = parseString();
            expect(':');
            v.oval[key] = parseValue();
            char c = peek();
            if (c == '}') { ++pos; break; }
            expect(',');
        }
        return v;
    }

public:
    explicit Parser(const std::string& src) : s(src) {}

    Value parseValue() {
        char c = peek();
        if (c == '{') return parseObject();
        if (c == '[') return parseArray();
        if (c == '"') {
            Value v;
            v.type = Value::Type::String;
            v.sval = parseString();
            return v;
        }
        if (c == 't') {
            if (s.compare(pos, 4, "true") != 0) throw std::runtime_error("Invalid token");
            pos += 4;
            Value v; v.type = Value::Type::Bool; v.bval = true; return v;
        }
        if (c == 'f') {
            if (s.compare(pos, 5, "false") != 0) throw std::runtime_error("Invalid token");
            pos += 5;
            Value v; v.type = Value::Type::Bool; v.bval = false; return v;
        }
        if (c == 'n') {
            if (s.compare(pos, 4, "null") != 0) throw std::runtime_error("Invalid token");
            pos += 4;
            return Value{};
        }
        if (c == '-' || std::isdigit(static_cast<unsigned char>(c))) {
            return parseNumber();
        }
        throw std::runtime_error(std::string("Unexpected char in JSON: ") + c);
    }
};

inline Value parseFile(const std::string& path) {
    std::ifstream ifs(path);
    if (!ifs) throw std::runtime_error("Cannot open JSON file: " + path);
    std::ostringstream ss;
    ss << ifs.rdbuf();
    std::string content = ss.str();
    Parser p(content);
    return p.parseValue();
}

} // namespace ray::json
