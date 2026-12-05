import bcrypt from 'bcryptjs';
import { query, isPostgres } from '../config/database.js';
import { signToken, getAuthUser } from '../utils/jwtHelper.js';

// In-memory fallback accounts (3 Roles: admin, mitra, kasir)
let memoryUsers = [
    { id: 1, username: 'admin', password: 'admin123', role: 'admin', nama: 'Admin Gudang Pusat', mitra_id: null, nama_booth: 'Gudang Pusat HALTEA', avatar: null, created_at: new Date() },
    { id: 2, username: 'mitra', password: 'mitra123', role: 'mitra', nama: 'Mitra Booth Pusat', mitra_id: 2, nama_booth: 'HALTEA Booth Pusat', avatar: null, created_at: new Date() },
    { id: 3, username: 'kasir', password: 'kasir123', role: 'kasir', nama: 'Kasir Booth Pusat', mitra_id: 2, nama_booth: 'HALTEA Booth Pusat', avatar: null, created_at: new Date() }
];

let usersSchemaChecked = false;
async function ensureUsersSchema() {
    if (usersSchemaChecked) return;
    usersSchemaChecked = true;
    try {
        if (isPostgres) {
            await query(`
                CREATE TABLE IF NOT EXISTS users (
                    id SERIAL PRIMARY KEY,
                    username VARCHAR(100) NOT NULL UNIQUE,
                    password VARCHAR(255) NOT NULL,
                    role VARCHAR(30) NOT NULL DEFAULT 'kasir',
                    nama VARCHAR(255),
                    mitra_id INT NULL,
                    nama_booth VARCHAR(120) NULL,
                    avatar TEXT NULL,
                    is_active SMALLINT NOT NULL DEFAULT 1,
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
                )
            `).catch(() => {});
            await query('ALTER TABLE users ADD COLUMN IF NOT EXISTS mitra_id INT NULL').catch(() => {});
            await query('ALTER TABLE users ADD COLUMN IF NOT EXISTS nama_booth VARCHAR(120) NULL').catch(() => {});
        } else {
            await query("ALTER TABLE users MODIFY COLUMN role VARCHAR(20) NOT NULL DEFAULT 'kasir'").catch(() => {});
            await query('ALTER TABLE users ADD COLUMN mitra_id INT NULL DEFAULT NULL').catch(() => {});
            await query('ALTER TABLE users ADD COLUMN nama_booth VARCHAR(120) NULL DEFAULT NULL').catch(() => {});
        }
    } catch (e) {
        // Ignore if DB offline or already migrated
    }
}

export async function login(req, res) {
    const { username = '', password = '' } = req.body || {};
    const cleanUser = username.trim();

    if (!cleanUser || !password) {
        return res.status(400).json({
            success: false,
            message: 'Username dan password wajib diisi'
        });
    }

    try {
        await ensureUsersSchema();

        // Auto-seed default accounts if table is empty
        try {
            const [userCount] = await query('SELECT COUNT(*) as count FROM users');
            if (Number(userCount?.[0]?.count || 0) === 0) {
                const hashAdmin = await bcrypt.hash('admin123', 10);
                const hashMitra = await bcrypt.hash('mitra123', 10);
                const hashKasir = await bcrypt.hash('kasir123', 10);
                const [insAdmin] = await query(
                    "INSERT INTO users (username, password, role, nama, mitra_id, nama_booth, avatar) VALUES ('admin', ?, 'admin', 'Admin Gudang Pusat', NULL, 'Gudang Pusat HALTEA', NULL)",
                    [hashAdmin]
                );
                const [insMitra] = await query(
                    "INSERT INTO users (username, password, role, nama, mitra_id, nama_booth, avatar) VALUES ('mitra', ?, 'mitra', 'Mitra Booth Pusat', NULL, 'HALTEA Booth Pusat', NULL)",
                    [hashMitra]
                );
                const mitraSeedId = insMitra?.insertId || 2;
                await query(
                    "INSERT INTO users (username, password, role, nama, mitra_id, nama_booth, avatar) VALUES ('kasir', ?, 'kasir', 'Kasir Booth Pusat', ?, 'HALTEA Booth Pusat', NULL)",
                    [hashKasir, mitraSeedId]
                );
            } else {
                // Ensure a default 'mitra' account exists if upgrading from 2-role DB
                const [mitraCheck] = await query("SELECT id FROM users WHERE role = 'mitra' LIMIT 1");
                if (!mitraCheck || mitraCheck.length === 0) {
                    const hashMitra = await bcrypt.hash('mitra123', 10);
                    const [ins] = await query(
                        "INSERT INTO users (username, password, role, nama, nama_booth, avatar) VALUES ('mitra', ?, 'mitra', 'Mitra Booth Pusat', 'HALTEA Booth Pusat', NULL)",
                        [hashMitra]
                    );
                    if (ins && ins.insertId) {
                        await query("UPDATE users SET mitra_id = ? WHERE role = 'kasir' AND mitra_id IS NULL", [ins.insertId]).catch(() => {});
                    }
                }
            }
        } catch (e) {
            console.warn('User seed check notice:', e.message);
        }

        const cleanDomain = cleanUser.replace('@haltea.com', '');
        const withDomain = cleanDomain + '@haltea.com';

        let user = null;
        try {
            const [users] = await query(`
                SELECT * FROM users 
                WHERE username = ? OR username = ? OR username = ? 
                LIMIT 1
            `, [cleanUser, withDomain, cleanDomain]);
            user = users[0];
        } catch (e) {
            user = memoryUsers.find(u => u.username === cleanUser || u.username === withDomain || u.username === cleanDomain);
        }

        let isValidPassword = false;
        if (user) {
            if (user.password === password) {
                isValidPassword = true;
            } else {
                try {
                    isValidPassword = await bcrypt.compare(password, user.password);
                } catch (e) {
                    isValidPassword = false;
                }
            }
        }

        if (user && isValidPassword) {
            const resolvedMitraId = user.role === 'mitra' ? user.id : (user.mitra_id || null);
            const payload = {
                id: user.id,
                username: user.username,
                role: user.role,
                nama: user.nama,
                mitra_id: resolvedMitraId,
                nama_booth: user.nama_booth || (user.role === 'mitra' ? user.nama : null)
            };
            const token = signToken(payload);

            return res.json({
                success: true,
                token,
                id: user.id,
                role: user.role,
                nama: user.nama,
                mitra_id: resolvedMitraId,
                nama_booth: payload.nama_booth,
                avatar: user.avatar
            });
        } else {
            return res.status(401).json({
                success: false,
                message: 'Username atau password salah'
            });
        }
    } catch (err) {
        return res.status(500).json({ success: false, message: err.message });
    }
}

export function logout(req, res) {
    return res.json({ success: true, message: 'Berhasil logout' });
}

export function status(req, res) {
    const user = getAuthUser(req);
    if (!user) {
        return res.json({ logged_in: false });
    }
    return res.json({
        logged_in: true,
        role: user.role,
        nama: user.nama,
        mitra_id: user.mitra_id || null,
        nama_booth: user.nama_booth || null,
        user: {
            id: user.id,
            username: user.username,
            role: user.role,
            nama: user.nama,
            mitra_id: user.mitra_id || null,
            nama_booth: user.nama_booth || null
        }
    });
}

export async function profile(req, res) {
    const auth = getAuthUser(req);
    if (!auth) {
        return res.status(401).json({ error: 'Unauthorized' });
    }

    try {
        const [users] = await query('SELECT id, username, role, nama, avatar FROM users WHERE id = ?', [auth.id]);
        if (!users[0]) {
            return res.status(404).json({ error: 'User tidak ditemukan' });
        }
        return res.json(users[0]);
    } catch (err) {
        const u = memoryUsers.find(x => x.id === auth.id);
        if (u) {
            return res.json({ id: u.id, username: u.username, role: u.role, nama: u.nama, avatar: u.avatar });
        }
        return res.status(500).json({ error: err.message });
    }
}

export async function updateProfile(req, res) {
    const auth = getAuthUser(req);
    if (!auth) {
        return res.status(401).json({ error: 'Unauthorized' });
    }

    const { nama, password, avatar } = req.body || {};

    try {
        let user = null;
        try {
            const [users] = await query('SELECT * FROM users WHERE id = ?', [auth.id]);
            user = users[0];
        } catch (e) {
            user = memoryUsers.find(x => x.id === auth.id);
        }

        if (!user) {
            return res.status(404).json({ error: 'User tidak ditemukan' });
        }

        const newNama = (nama !== undefined && nama.trim() !== '') ? nama.trim() : user.nama;
        const newAvatar = (avatar !== undefined) ? avatar : user.avatar;
        let newPassword = user.password;

        if (password && password.trim() !== '') {
            newPassword = await bcrypt.hash(password.trim(), 10);
        }

        try {
            await query(`
                UPDATE users 
                SET nama = ?, password = ?, avatar = ? 
                WHERE id = ?
            `, [newNama, newPassword, newAvatar, auth.id]);
        } catch (e) {
            user.nama = newNama;
            user.password = newPassword;
            user.avatar = newAvatar;
        }

        return res.json({
            success: true,
            message: 'Profil berhasil diperbarui',
            user: {
                id: user.id,
                username: user.username,
                role: user.role,
                nama: newNama,
                avatar: newAvatar
            }
        });
    } catch (err) {
        return res.status(500).json({ error: err.message });
    }
}

// ============================================================
// USER MANAGEMENT (ADMIN & MITRA)
// ============================================================

export async function listUsers(req, res) {
    await ensureUsersSchema();
    const auth = req.user || getAuthUser(req);
    const isMitra = auth && auth.role === 'mitra';

    try {
        let rows = [];
        if (isMitra) {
            const [resRows] = await query(
                "SELECT id, username, role, nama, mitra_id, nama_booth, avatar, created_at FROM users WHERE role = 'kasir' AND mitra_id = ? ORDER BY id ASC",
                [auth.id]
            );
            rows = resRows || [];
        } else {
            const [resRows] = await query(
                'SELECT id, username, role, nama, mitra_id, nama_booth, avatar, created_at FROM users ORDER BY id ASC'
            );
            rows = resRows || [];
        }
        return res.json(rows);
    } catch (err) {
        let list = memoryUsers;
        if (isMitra) {
            list = memoryUsers.filter(u => u.role === 'kasir' && String(u.mitra_id) === String(auth.id));
        }
        return res.json(list.map(u => ({
            id: u.id,
            username: u.username,
            role: u.role,
            nama: u.nama,
            mitra_id: u.mitra_id || null,
            nama_booth: u.nama_booth || null,
            avatar: u.avatar,
            created_at: u.created_at
        })));
    }
}

export async function createUser(req, res) {
    await ensureUsersSchema();
    const auth = req.user || getAuthUser(req);
    const isMitra = auth && auth.role === 'mitra';

    const { username = '', password = '', nama = '', role = 'kasir', mitra_id = null, nama_booth = '' } = req.body || {};
    const cleanUser = username.trim().toLowerCase();
    const cleanNama = nama.trim() || cleanUser;

    // Mitra can ONLY create 'kasir' accounts tied to themselves
    let cleanRole = 'kasir';
    if (!isMitra) {
        if (role === 'admin' || role === 'mitra' || role === 'kasir') cleanRole = role;
    }

    const resolvedMitraId = isMitra
        ? auth.id
        : (cleanRole === 'kasir' ? (mitra_id ? parseInt(mitra_id, 10) : null) : null);
    const resolvedBooth = isMitra
        ? (auth.nama_booth || auth.nama || 'Booth Mitra')
        : (nama_booth.trim() || (cleanRole === 'mitra' ? cleanNama : null));

    if (!cleanUser || !password) {
        return res.status(400).json({ success: false, message: 'Username dan Password wajib diisi.' });
    }

    try {
        // Check duplicate
        try {
            const [existing] = await query('SELECT id FROM users WHERE username = ? LIMIT 1', [cleanUser]);
            if (existing && existing.length > 0) {
                return res.status(400).json({ success: false, message: `Username '${cleanUser}' sudah digunakan.` });
            }
        } catch (e) {
            if (memoryUsers.some(u => u.username === cleanUser)) {
                return res.status(400).json({ success: false, message: `Username '${cleanUser}' sudah digunakan.` });
            }
        }

        const hashedPass = await bcrypt.hash(password.trim(), 10);
        const [result] = await query(
            'INSERT INTO users (username, password, role, nama, mitra_id, nama_booth, avatar) VALUES (?, ?, ?, ?, ?, ?, NULL)',
            [cleanUser, hashedPass, cleanRole, cleanNama, resolvedMitraId, resolvedBooth]
        );

        return res.status(201).json({
            success: true,
            message: `Akun ${cleanNama} (${cleanUser} - ${cleanRole.toUpperCase()}) berhasil dibuat!`,
            id: result.insertId
        });
    } catch (err) {
        // Memory fallback
        const newObj = {
            id: Date.now(),
            username: cleanUser,
            password: password.trim(),
            role: cleanRole,
            nama: cleanNama,
            mitra_id: resolvedMitraId,
            nama_booth: resolvedBooth,
            avatar: null,
            created_at: new Date()
        };
        memoryUsers.push(newObj);
        return res.status(201).json({
            success: true,
            message: `Akun ${cleanNama} (${cleanUser} - ${cleanRole.toUpperCase()}) berhasil dibuat!`,
            id: newObj.id
        });
    }
}

export async function updateUser(req, res) {
    await ensureUsersSchema();
    const auth = req.user || getAuthUser(req);
    const isMitra = auth && auth.role === 'mitra';
    const { id } = req.params;
    const { nama, password, role, mitra_id, nama_booth } = req.body || {};

    try {
        let user = null;
        try {
            const [rows] = await query('SELECT * FROM users WHERE id = ?', [id]);
            user = rows[0];
        } catch (e) {
            user = memoryUsers.find(u => u.id === parseInt(id, 10));
        }

        if (!user) {
            return res.status(404).json({ success: false, message: 'Akun tidak ditemukan.' });
        }

        if (isMitra && (user.role !== 'kasir' || String(user.mitra_id) !== String(auth.id))) {
            return res.status(403).json({ success: false, message: 'Mitra hanya dapat mengubah akun kasir miliknya sendiri.' });
        }

        const newNama = (nama !== undefined && nama.trim() !== '') ? nama.trim() : user.nama;
        const newRole = (!isMitra && role !== undefined) ? role : user.role;
        const newMitraId = isMitra ? auth.id : (mitra_id !== undefined ? (mitra_id ? parseInt(mitra_id, 10) : null) : user.mitra_id);
        const newBooth = nama_booth !== undefined ? nama_booth.trim() : user.nama_booth;
        let newPassword = user.password;

        if (password && password.trim() !== '') {
            newPassword = await bcrypt.hash(password.trim(), 10);
        }

        try {
            await query(
                'UPDATE users SET nama = ?, role = ?, password = ?, mitra_id = ?, nama_booth = ? WHERE id = ?',
                [newNama, newRole, newPassword, newMitraId, newBooth, id]
            );
        } catch (e) {
            user.nama = newNama;
            user.role = newRole;
            user.password = newPassword;
            user.mitra_id = newMitraId;
            user.nama_booth = newBooth;
        }

        return res.json({
            success: true,
            message: 'Akun berhasil diperbarui!',
            user: { id, nama: newNama, role: newRole, mitra_id: newMitraId, nama_booth: newBooth }
        });
    } catch (err) {
        return res.status(500).json({ success: false, message: err.message });
    }
}

export async function deleteUser(req, res) {
    const auth = req.user || getAuthUser(req);
    const isMitra = auth && auth.role === 'mitra';
    const { id } = req.params;

    if (auth && String(auth.id) === String(id)) {
        return res.status(400).json({ success: false, message: 'Tidak dapat menghapus akun yang sedang login!' });
    }

    try {
        if (isMitra) {
            let target = null;
            try {
                const [rows] = await query('SELECT id, role, mitra_id FROM users WHERE id = ?', [id]);
                target = rows[0];
            } catch (e) {
                target = memoryUsers.find(u => u.id === parseInt(id, 10));
            }
            if (!target || target.role !== 'kasir' || String(target.mitra_id) !== String(auth.id)) {
                return res.status(403).json({ success: false, message: 'Mitra hanya dapat menghapus kasir miliknya sendiri.' });
            }
        }
        try {
            await query('DELETE FROM users WHERE id = ?', [id]);
        } catch (e) {
            memoryUsers = memoryUsers.filter(u => u.id !== parseInt(id, 10));
        }
        return res.json({ success: true, message: 'Akun berhasil dihapus!' });
    } catch (err) {
        return res.status(500).json({ success: false, message: err.message });
    }
}
