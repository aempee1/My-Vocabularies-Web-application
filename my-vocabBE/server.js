const express = require('express');
const mysql = require('mysql2/promise');
const cors = require('cors');
const app = express();
require('dotenv').config();
// Middleware
app.use(cors({origin: 'http://localhost:8080'})); // Adjust origin as needed
app.use(express.json());

// Database connection configuration
const dbConfig = {
    host: process.env.DB_HOST, // เปลี่ยนเป็น host ของ MySQL
    user: process.env.DB_USER, // เปลี่ยนเป็น username ของ MySQL
    password: process.env.DB_PASSWORD, // เปลี่ยนเป็น password ของ MySQL
    database: process.env.DB_NAME ,
    charset: 'utf8mb4'
};

// Function to capitalize first letter
const capitalizeFirstLetter = (str) => {
    if (!str) return str;
    return str.charAt(0).toUpperCase() + str.slice(1).toLowerCase();
};

// GET all vocabularies
app.get('/api/vocabularies', async (req, res) => {
    try {
        const connection = await mysql.createConnection(dbConfig);
        const [rows] = await connection.execute('SELECT * FROM vocap');
        await connection.end();

        res.status(200).json(rows);
    } catch (error) {
        console.error('Error fetching vocabularies:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// GET vocabulary by ID
app.get('/api/vocabularies/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const connection = await mysql.createConnection(dbConfig);
        const [rows] = await connection.execute('SELECT * FROM vocap WHERE id = ?', [id]);
        await connection.end();

        if (rows.length === 0) {
            return res.status(404).json({ error: 'Vocabulary not found' });
        }

        res.status(200).json(rows[0]);
    } catch (error) {
        console.error('Error fetching vocabulary:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// POST new vocabulary (support single or bulk insert)
app.post('/api/vocabularies', async (req, res) => {
    try {
        const body = req.body;

        // Create database connection
        const connection = await mysql.createConnection(dbConfig);
        await connection.beginTransaction(); // Start transaction

        let insertedIds = [];
        
        // Handle both single object and array
        const vocabularies = Array.isArray(body) ? body : [body];

        // Validate and process each vocabulary
        for (const vocab of vocabularies) {
            const { word, role, meaning } = vocab;

            // Validate input
            if (!word || !role || !meaning) {
                console.log('Invalid vocabulary:', vocab);
                await connection.rollback();
                return res.status(400).json({ error: `All fields are required for vocabulary: ${JSON.stringify(vocab)}` });
            }

            // Capitalize word
            const formattedWord = capitalizeFirstLetter(word.trim());

            // Insert vocabulary into database
            try {
                const [result] = await connection.execute(
                    'INSERT INTO vocap (word, role, meaning) VALUES (?, ?, ?)',
                    [formattedWord, role, meaning.trim()]
                );
                insertedIds.push(result.insertId);
            } catch (error) {
                if (error.code === 'ER_DUP_ENTRY') {
                    await connection.rollback();
                    return res.status(409).json({ error: `Word "${formattedWord}" already exists` });
                }
                throw error; // Rethrow other errors
            }
        }

        // Commit transaction
        await connection.commit();
        await connection.end();

        res.status(201).json({
            message: `Successfully saved ${insertedIds.length} vocabular${insertedIds.length > 1 ? 'ies' : 'y'}`,
            ids: insertedIds
        });
    } catch (error) {
        console.error('Error saving vocabularies:', error);
        if (connection) {
            await connection.rollback();
            await connection.end();
        }
        res.status(500).json({ error: 'Internal server error' });
    }
});

// PUT update vocabulary by ID
app.put('/api/vocabularies/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const { word, role, meaning } = req.body;

        // Validate input
        if (!word || !role || !meaning) {
            console.log('Received body:', req.body);
            return res.status(400).json({ error: 'All fields are required' });
        }

        // Capitalize word
        const formattedWord = capitalizeFirstLetter(word.trim());

        // Create database connection
        const connection = await mysql.createConnection(dbConfig);

        // Check if vocabulary exists
        const [rows] = await connection.execute('SELECT * FROM vocap WHERE id = ?', [id]);
        if (rows.length === 0) {
            await connection.end();
            return res.status(404).json({ error: 'Vocabulary not found' });
        }

        // Update vocabulary
        const [result] = await connection.execute(
            'UPDATE vocap SET word = ?, role = ?, meaning = ? WHERE id = ?',
            [formattedWord, role, meaning.trim(), id]
        );

        await connection.end();

        if (result.affectedRows === 0) {
            return res.status(400).json({ error: 'Failed to update vocabulary' });
        }

        res.status(200).json({ message: 'Vocabulary updated successfully' });
    } catch (error) {
        if (error.code === 'ER_DUP_ENTRY') {
            return res.status(409).json({ error: 'Word already exists' });
        }
        console.error('Error updating vocabulary:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// DELETE vocabulary by ID
app.delete('/api/vocabularies/:id', async (req, res) => {
    try {
        const { id } = req.params;

        // Create database connection
        const connection = await mysql.createConnection(dbConfig);

        // Check if vocabulary exists
        const [rows] = await connection.execute('SELECT * FROM vocap WHERE id = ?', [id]);
        if (rows.length === 0) {
            await connection.end();
            return res.status(404).json({ error: 'Vocabulary not found' });
        }

        // Delete vocabulary
        const [result] = await connection.execute('DELETE FROM vocap WHERE id = ?', [id]);
        await connection.end();

        if (result.affectedRows === 0) {
            return res.status(400).json({ error: 'Failed to delete vocabulary' });
        }

        res.status(200).json({ message: 'Vocabulary deleted successfully' });
    } catch (error) {
        console.error('Error deleting vocabulary:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// Start server
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
});