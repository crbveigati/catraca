// Cria o banco de testes (catraca_test) se ainda não existir. Usado por ./scripts/gates.sh.
import pg from 'pg';

const url = new URL(process.env.DATABASE_URL);
const dbName = url.pathname.slice(1);
if (!dbName.endsWith('_test')) { console.error('DATABASE_URL precisa apontar para um banco *_test'); process.exit(1); }
url.pathname = '/postgres';
const client = new pg.Client({ connectionString: url.toString() });
await client.connect();
const { rowCount } = await client.query('SELECT 1 FROM pg_database WHERE datname = $1', [dbName]);
if (!rowCount) await client.query('CREATE DATABASE "' + dbName + '"');
await client.end();
console.log('banco de testes pronto: ' + dbName);
