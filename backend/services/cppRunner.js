const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

const CPP_BIN_DIR = path.resolve(__dirname, '../../cpp/bin');
const ALLOWED_BINARIES = new Set(['merge_sort', 'greedy_allocation', 'knapsack', 'backtracking']);
const MAX_OUTPUT_BYTES = 5 * 1024 * 1024; // 5 MB safety limit

/**
 * Resolves the compiled binary path for the current OS (Windows uses .exe).
 * Validates against an explicit allowlist to prevent path traversal or arbitrary execution.
 * @param {string} binaryBaseName
 * @returns {string}
 */
function resolveBinaryPath(binaryBaseName) {
  if (!ALLOWED_BINARIES.has(binaryBaseName)) {
    const err = new Error(`Disallowed C++ binary name: '${binaryBaseName}'.`);
    err.statusCode = 400;
    err.code = 'INVALID_ALGORITHM_BINARY';
    throw err;
  }

  const isWindows = process.platform === 'win32';
  const candidate = path.join(CPP_BIN_DIR, isWindows ? `${binaryBaseName}.exe` : binaryBaseName);
  if (fs.existsSync(candidate)) {
    return candidate;
  }
  const fallback = path.join(CPP_BIN_DIR, binaryBaseName);
  if (fs.existsSync(fallback)) {
    return fallback;
  }
  const err = new Error(
    `Compiled C++ binary '${binaryBaseName}' not found in ${CPP_BIN_DIR}. Please compile C++ algorithms with g++ first.`
  );
  err.statusCode = 500;
  err.code = 'CPP_BINARY_MISSING';
  throw err;
}

/**
 * Executes a compiled C++ DAA algorithm binary via child_process.spawn (no shell).
 * Sends JSON payload to stdin and parses JSON output from stdout.
 *
 * @param {string} binaryBaseName
 * @param {object} payload
 * @param {number} timeoutMs
 * @returns {Promise<object>}
 */
function runCppAlgorithm(binaryBaseName, payload, timeoutMs = 8000) {
  return new Promise((resolve, reject) => {
    let binaryPath;
    try {
      binaryPath = resolveBinaryPath(binaryBaseName);
    } catch (err) {
      return reject(err);
    }

    const child = spawn(binaryPath, [], {
      stdio: ['pipe', 'pipe', 'pipe'],
      shell: false
    });

    let stdout = '';
    let stderr = '';
    let finished = false;

    const timer = setTimeout(() => {
      if (!finished) {
        finished = true;
        child.kill('SIGKILL');
        const err = new Error(`C++ algorithm '${binaryBaseName}' timed out after ${timeoutMs}ms.`);
        err.statusCode = 504;
        err.code = 'CPP_EXECUTION_TIMEOUT';
        reject(err);
      }
    }, timeoutMs);

    child.stdout.on('data', (chunk) => {
      if (finished) return;
      stdout += chunk.toString('utf8');
      if (Buffer.byteLength(stdout, 'utf8') > MAX_OUTPUT_BYTES) {
        finished = true;
        clearTimeout(timer);
        child.kill('SIGKILL');
        const err = new Error(`C++ algorithm '${binaryBaseName}' output exceeded ${MAX_OUTPUT_BYTES} bytes.`);
        err.statusCode = 500;
        err.code = 'CPP_OUTPUT_TOO_LARGE';
        reject(err);
      }
    });

    child.stderr.on('data', (chunk) => {
      if (stderr.length < 4096) {
        stderr += chunk.toString('utf8');
      }
    });

    child.on('error', (err) => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      err.statusCode = 500;
      reject(err);
    });

    child.on('close', (code) => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);

      const trimmed = stdout.trim();
      if (!trimmed) {
        const err = new Error(`C++ algorithm '${binaryBaseName}' produced empty output (exit code ${code}). ${stderr}`);
        err.statusCode = 500;
        return reject(err);
      }

      try {
        const parsed = JSON.parse(trimmed);
        if (code !== 0 && !parsed.error) {
          parsed.error = stderr || `Exited with status ${code}`;
        }
        resolve(parsed);
      } catch (parseErr) {
        const err = new Error(
          `Failed to parse JSON output from '${binaryBaseName}': ${parseErr.message}. Output: ${trimmed.slice(0, 300)}`
        );
        err.statusCode = 500;
        reject(err);
      }
    });

    try {
      child.stdin.write(JSON.stringify(payload));
      child.stdin.end();
    } catch (writeErr) {
      if (!finished) {
        finished = true;
        clearTimeout(timer);
        reject(writeErr);
      }
    }
  });
}

module.exports = {
  runCppAlgorithm,
  resolveBinaryPath
};
