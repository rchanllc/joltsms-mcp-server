const minimumVersions = new Map([
  [22, [24, 0]],
  [24, [24, 0]],
  [26, [15, 0]],
]);

/** Enforce the December 2026 security patches even when npm only warns about engines. */
export function assertSupportedNode(version = process.versions.node): void {
  const match = /^(\d+)\.(\d+)\.(\d+)$/.exec(version);
  if (match) {
    const [major, minor, patch] = match.slice(1).map(Number);
    const minimum = minimumVersions.get(major);
    if (minimum && (minor > minimum[0] || (minor === minimum[0] && patch >= minimum[1]))) {
      return;
    }
  }

  throw new Error(
    `JoltSMS MCP requires patched Node.js 22 (22.24.0+), 24 (24.24.0+), or 26 (26.15.0+); found ${version}. ` +
    'Update the Node.js installation used by your MCP client, then restart the MCP connection.'
  );
}
