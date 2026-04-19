// routes/recipes.js
const express = require('express');
const { v4: uuidv4 } = require('uuid');
const { query } = require('../db');
const { requireAuth, optionalAuth } = require('../middleware/auth');

const router = express.Router();

// GET /api/recipes
router.get('/', optionalAuth, async (req, res) => {
  try {
    const { sort, search } = req.query;
    let orderBy = 'r.created_at DESC';
    if (sort === 'most-liked')    orderBy = 'r.likes DESC';
    if (sort === 'least-liked')   orderBy = 'r.likes ASC';
    if (sort === 'oldest')        orderBy = 'r.created_at ASC';
    if (sort === 'highest-rated') orderBy = 'r.rating DESC';
    if (sort === 'lowest-rated')  orderBy = 'r.rating ASC';
    if (sort === 'least-likes')   orderBy = 'r.likes ASC';

    let sql = `
      SELECT r.*, u.name AS author_name, u.avatar AS author_avatar, u.country AS author_country,
             (SELECT COUNT(*) FROM comments WHERE recipe_id=r.id) AS comment_count
      FROM recipes r JOIN users u ON u.id=r.author_id`;
    const params = [];

    if (search) {
      params.push(`%${search}%`);
      sql += ` WHERE r.title ILIKE $1 OR u.name ILIKE $1`;
    }
    sql += ` ORDER BY ${orderBy}`;

    const result = await query(sql, params);
    const recipes = result.rows;

    if (req.user) {
      const likesRes = await query('SELECT recipe_id, type FROM likes WHERE user_id=$1', [req.user.id]);
      const map = {};
      likesRes.rows.forEach(l => { map[l.recipe_id] = l.type; });
      recipes.forEach(r => { r.user_like = map[r.id] || null; });
    }

    res.json(recipes);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'حصل خطأ' });
  }
});

// GET /api/recipes/:id
router.get('/:id', optionalAuth, async (req, res) => {
  try {
    const result = await query(`
      SELECT r.*, u.name AS author_name, u.avatar AS author_avatar, u.country AS author_country
      FROM recipes r JOIN users u ON u.id=r.author_id WHERE r.id=$1`, [req.params.id]);
    if (!result.rows[0]) return res.status(404).json({ error: 'الوصفة مش موجودة' });

    const recipe = result.rows[0];
    const comments = await query(`
      SELECT c.*, u.name AS user_name, u.avatar AS user_avatar
      FROM comments c JOIN users u ON u.id=c.user_id
      WHERE c.recipe_id=$1 ORDER BY c.created_at DESC`, [req.params.id]);
    recipe.comments = comments.rows;

    if (req.user) {
      const like = await query('SELECT type FROM likes WHERE user_id=$1 AND recipe_id=$2', [req.user.id, req.params.id]);
      recipe.user_like = like.rows[0] ? like.rows[0].type : null;
    }
    res.json(recipe);
  } catch (err) { res.status(500).json({ error: 'حصل خطأ' }); }
});

// POST /api/recipes
router.post('/', requireAuth, async (req, res) => {
  try {
    const { title, ingredients, steps, emoji, category, cook_time, bg_color, image } = req.body;
    if (!title || !ingredients || !steps)
      return res.status(400).json({ error: 'العنوان والمكونات والخطوات مطلوبين' });

    const id = uuidv4();
    await query(
      'INSERT INTO recipes (id,title,author_id,emoji,category,cook_time,bg_color,image,ingredients,steps) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)',
      [id, title.trim(), req.user.id, emoji||'🍽', category||'أخرى', cook_time||'30 دقيقة', bg_color||'#fff3ee', image||null, ingredients.trim(), steps.trim()]
    );
    const recipe = await query('SELECT * FROM recipes WHERE id=$1', [id]);
    res.status(201).json({ message: 'تمت إضافة الوصفة', recipe: recipe.rows[0] });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'حصل خطأ' });
  }
});

// PUT /api/recipes/:id
router.put('/:id', requireAuth, async (req, res) => {
  try {
    const result = await query('SELECT * FROM recipes WHERE id=$1', [req.params.id]);
    const recipe = result.rows[0];
    if (!recipe) return res.status(404).json({ error: 'الوصفة مش موجودة' });
    if (recipe.author_id !== req.user.id && !req.user.isAdmin)
      return res.status(403).json({ error: 'مش مسموح تعدل وصفة غيرك' });

    const { title, ingredients, steps, emoji, category, cook_time, bg_color, image } = req.body;
    await query(
      'UPDATE recipes SET title=$1,ingredients=$2,steps=$3,emoji=$4,category=$5,cook_time=$6,bg_color=$7,image=$8 WHERE id=$9',
      [title||recipe.title, ingredients||recipe.ingredients, steps||recipe.steps,
       emoji||recipe.emoji, category||recipe.category, cook_time||recipe.cook_time,
       bg_color||recipe.bg_color, image!==undefined?image:recipe.image, req.params.id]
    );
    res.json({ message: 'تم تعديل الوصفة' });
  } catch (err) { res.status(500).json({ error: 'حصل خطأ' }); }
});

// DELETE /api/recipes/:id
router.delete('/:id', requireAuth, async (req, res) => {
  try {
    const result = await query('SELECT * FROM recipes WHERE id=$1', [req.params.id]);
    const recipe = result.rows[0];
    if (!recipe) return res.status(404).json({ error: 'الوصفة مش موجودة' });
    if (recipe.author_id !== req.user.id && !req.user.isAdmin)
      return res.status(403).json({ error: 'مش مسموح تحذف وصفة غيرك' });
    await query('DELETE FROM recipes WHERE id=$1', [req.params.id]);
    res.json({ message: 'تم حذف الوصفة' });
  } catch (err) { res.status(500).json({ error: 'حصل خطأ' }); }
});

// POST /api/recipes/:id/like
router.post('/:id/like', requireAuth, async (req, res) => {
  try {
    const { type } = req.body;
    if (!['like','dislike'].includes(type))
      return res.status(400).json({ error: 'النوع لازم like أو dislike' });

    const recipe = await query('SELECT id FROM recipes WHERE id=$1', [req.params.id]);
    if (!recipe.rows[0]) return res.status(404).json({ error: 'الوصفة مش موجودة' });

    const existing = await query('SELECT type FROM likes WHERE user_id=$1 AND recipe_id=$2', [req.user.id, req.params.id]);

    if (existing.rows[0]) {
      if (existing.rows[0].type === type) {
        await query('DELETE FROM likes WHERE user_id=$1 AND recipe_id=$2', [req.user.id, req.params.id]);
        if (type === 'like')    await query('UPDATE recipes SET likes=GREATEST(0,likes-1) WHERE id=$1', [req.params.id]);
        if (type === 'dislike') await query('UPDATE recipes SET dislikes=GREATEST(0,dislikes-1) WHERE id=$1', [req.params.id]);
        return res.json({ action: 'removed', type });
      } else {
        await query('UPDATE likes SET type=$1 WHERE user_id=$2 AND recipe_id=$3', [type, req.user.id, req.params.id]);
        if (type === 'like')    await query('UPDATE recipes SET likes=likes+1,dislikes=GREATEST(0,dislikes-1) WHERE id=$1', [req.params.id]);
        if (type === 'dislike') await query('UPDATE recipes SET dislikes=dislikes+1,likes=GREATEST(0,likes-1) WHERE id=$1', [req.params.id]);
      }
    } else {
      await query('INSERT INTO likes (user_id,recipe_id,type) VALUES ($1,$2,$3)', [req.user.id, req.params.id, type]);
      if (type === 'like')    await query('UPDATE recipes SET likes=likes+1 WHERE id=$1', [req.params.id]);
      if (type === 'dislike') await query('UPDATE recipes SET dislikes=dislikes+1 WHERE id=$1', [req.params.id]);
    }

    const updated = await query('SELECT likes,dislikes FROM recipes WHERE id=$1', [req.params.id]);
    res.json({ action: 'added', type, ...updated.rows[0] });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'حصل خطأ' });
  }
});

// POST /api/recipes/:id/comments
router.post('/:id/comments', requireAuth, async (req, res) => {
  try {
    const { text, stars, photo } = req.body;
    if (!text) return res.status(400).json({ error: 'اكتب تعليقك' });
    if (!stars || stars < 1 || stars > 5) return res.status(400).json({ error: 'التقييم من 1 لـ 5' });

    const recipe = await query('SELECT id FROM recipes WHERE id=$1', [req.params.id]);
    if (!recipe.rows[0]) return res.status(404).json({ error: 'الوصفة مش موجودة' });

    const id = uuidv4();
    await query(
      'INSERT INTO comments (id,recipe_id,user_id,stars,text,photo) VALUES ($1,$2,$3,$4,$5,$6)',
      [id, req.params.id, req.user.id, parseInt(stars), text.trim(), photo||null]
    );

    const avg = await query('SELECT AVG(stars) AS avg FROM comments WHERE recipe_id=$1', [req.params.id]);
    await query('UPDATE recipes SET rating=$1 WHERE id=$2',
      [Math.round(avg.rows[0].avg * 10) / 10, req.params.id]);

    res.status(201).json({ message: 'تم إضافة التعليق', id });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'حصل خطأ' });
  }
});

module.exports = router;
