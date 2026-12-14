# Production Dockerfile for Railway (Node.js + Express + C++17 DAA Algorithms)
FROM node:22-alpine

# Install g++ compiler and standard build tools for C++17 DAA algorithms
RUN apk add --no-cache g++

WORKDIR /app

# Install backend dependencies first for optimal Docker layer caching
COPY backend/package*.json ./backend/
RUN npm --prefix backend install --omit=dev

# Copy C++ algorithm source files and compile all four into cpp/bin/
COPY cpp/ ./cpp/
RUN mkdir -p cpp/bin && \
    g++ -std=c++17 -O2 cpp/merge_sort.cpp -o cpp/bin/merge_sort && \
    g++ -std=c++17 -O2 cpp/greedy_allocation.cpp -o cpp/bin/greedy_allocation && \
    g++ -std=c++17 -O2 cpp/knapsack.cpp -o cpp/bin/knapsack && \
    g++ -std=c++17 -O2 cpp/backtracking.cpp -o cpp/bin/backtracking

# Copy backend, frontend, and database schema
COPY backend/ ./backend/
COPY frontend/ ./frontend/
COPY database/ ./database/

ENV NODE_ENV=production
EXPOSE 3000

CMD ["node", "backend/server.js"]
