import 'dotenv/config';

const apiBase = process.env.VAULTMESH_API_URL || 'http://localhost:8080';
const [, , command, ...args] = process.argv;

async function main() {
  switch (command) {
    case 'health': {
      const res = await fetch(`${apiBase}/api/health`);
      console.log(JSON.stringify(await res.json(), null, 2));
      break;
    }
    case 'nodes': {
      const token = args[0] || process.env.VAULTMESH_TOKEN;
      if (!token) {
        console.error('Usage: npm run cli -- nodes <JWT_TOKEN>');
        process.exit(1);
      }
      const res = await fetch(`${apiBase}/api/admin/nodes`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      console.log(JSON.stringify(await res.json(), null, 2));
      break;
    }
    case 'env': {
      console.log({
        nodeVersion: process.version,
        platform: process.platform,
        pid: process.pid,
        cwd: process.cwd(),
        storeMode: process.env.STORE_MODE || 'memory',
        apiBase,
      });
      break;
    }
    default: {
      console.log('VaultMesh CLI (Node.js Process & CLI)');
      console.log('Commands:');
      console.log('  npm run cli -- health            Check control-plane health');
      console.log('  npm run cli -- nodes <JWT_TOKEN> List storage nodes');
      console.log('  npm run cli -- env               Print process & env diagnostics');
      process.exit(command ? 1 : 0);
    }
  }
}

main().catch((err) => {
  console.error('CLI Error:', err);
  process.exit(1);
});
