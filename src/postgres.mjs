export async function postgres(connectionString) {
    const { default: pg } = await import('pg');
    const pool = new pg.Pool({ connectionString, max: 8, application_name: 'vyra', options: '-c search_path=vyra,pg_catalog' });
    await pool.query('CREATE SCHEMA IF NOT EXISTS vyra');
    const query = (sql, args = []) => pool.query(sql, args);
    return { query, exec: query, listen: async (channel, callback) => {
            if (channel !== 'vyra_activity')
                throw Error('Unsupported channel');
            const client = await pool.connect();
            await client.query('LISTEN vyra_activity');
            client.on('notification', evt => callback(evt.payload));
            return async () => {
                await client.query('UNLISTEN vyra_activity');
                client.release();
            };
        }, close: () => pool.end(), transaction: async (fn) => {
            const c = await pool.connect();
            try {
                await c.query('BEGIN');
                const query = (s, a = []) => c.query(s, a);
                const val = await fn({ query, exec: query });
                await c.query('COMMIT');
                return val;
            }
            catch (e) {
                await c.query('ROLLBACK');
                throw e;
            }
            finally {
                c.release();
            }
        } };
}
