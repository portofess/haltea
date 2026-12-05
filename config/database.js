import mysql from 'mysql2/promise';
import pg from 'pg';
import dotenv from 'dotenv';

dotenv.config();

const pgConnStr = process.env.DATABASE_URL || process.env.POSTGRES_URL || process.env.SUPABASE_DB_URL || '';
export const isPostgres = Boolean(pgConnStr);

let mysqlPool = null;
let pgPool = null;

if (isPostgres) {
    const { Pool } = pg;
    pgPool = new Pool({
        connectionString: pgConnStr,
        ssl: pgConnStr.includes('localhost') || pgConnStr.includes('127.0.0.1')
            ? false
            : { rejectUnauthorized: false },
        max: 10
    });
} else {
    mysqlPool = mysql.createPool({
        host: process.env.DB_HOST || 'localhost',
        port: Number(process.env.DB_PORT || 3307),
        user: process.env.DB_USER || 'root',
        password: process.env.DB_PASSWORD || process.env.DB_PASS || '',
        database: process.env.DB_NAME || 'haltea_db',
        waitForConnections: true,
        connectionLimit: 10,
        queueLimit: 0,
        decimalNumbers: true
    });
}

function convertMysqlPlaceholdersToPg(sql) {
    let idx = 0;
    let inSingle = false;
    let out = '';
    for (let i = 0; i < sql.length; i++) {
        const ch = sql[i];
        if (ch === "'" && sql[i - 1] !== '\\') {
            inSingle = !inSingle;
            out += ch;
        } else if (ch === '?' && !inSingle) {
            idx += 1;
            out += `$${idx}`;
        } else if (ch === '`' && !inSingle) {
            out += '"';
        } else {
            out += ch;
        }
    }
    return out;
}

function normalizePgSql(rawSql) {
    let sql = convertMysqlPlaceholdersToPg(rawSql.trim());
    // Convert CONCAT("%", $n, "%") or similar double-quoted literals if any remain
    const upper = sql.toUpperCase();
    const isInsert = upper.startsWith('INSERT INTO');
    const hasReturning = /\bRETURNING\b/i.test(sql);
    const isMetaTable = /\bINSERT\s+INTO\s+"?meta"?\b/i.test(sql);
    const isMultiValues = /\)\s*,\s*\(/s.test(sql);
    if (isInsert && !hasReturning && !isMetaTable && !isMultiValues) {
        sql = sql.replace(/;\s*$/, '') + ' RETURNING id';
    }
    return sql;
}

async function execPg(executor, sql, params = []) {
    const pgSql = normalizePgSql(sql);
    const res = await executor.query(pgSql, params);
    const rows = res.rows || [];
    const insertId = rows[0] && rows[0].id !== undefined ? Number(rows[0].id) : null;
    return [rows, { insertId, affectedRows: res.rowCount || 0 }];
}

export async function query(sql, params = []) {
    if (isPostgres) {
        return execPg(pgPool, sql, params);
    }
    return mysqlPool.query(sql, params);
}

export async function getConnection() {
    if (isPostgres) {
        const client = await pgPool.connect();
        return {
            query: (sql, params = []) => execPg(client, sql, params),
            beginTransaction: () => client.query('BEGIN'),
            commit: () => client.query('COMMIT'),
            rollback: () => client.query('ROLLBACK'),
            release: () => client.release()
        };
    }
    return mysqlPool.getConnection();
}

export async function upsertMeta(key, value) {
    if (isPostgres) {
        await query(
            'INSERT INTO meta ("key", "value") VALUES (?, ?) ON CONFLICT ("key") DO UPDATE SET "value" = EXCLUDED."value"',
            [key, String(value)]
        );
    } else {
        await query(
            'INSERT INTO meta (`key`, `value`) VALUES (?, ?) ON DUPLICATE KEY UPDATE `value` = ?',
            [key, String(value), String(value)]
        );
    }
}

export default {
    query,
    getConnection,
    upsertMeta,
    isPostgres,
    pool: isPostgres ? pgPool : mysqlPool
};
