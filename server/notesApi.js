import { Router } from 'express';
import { nanoid } from 'nanoid';
import { readNotes, writeNotes } from './utils/dataHelpers.js';

const router = Router();

// READ
router.get('/', async (req, res) => {
  const { eventId } = req.query;
  const notes = await readNotes();
  res.json(eventId ? notes.filter(n => n.eventId === eventId) : notes);
});

// CREATE
router.post('/', async (req, res) => {
  const { eventId, text } = req.body;
  if (!eventId || !text) return res.status(400).send('Missing eventId/text');
  const notes = await readNotes();
  const newNote = {
    noteId: nanoid(),
    eventId,
    text,
    createdAt: new Date().toISOString()
  };
  notes.push(newNote);
  await writeNotes(notes);
  res.status(201).json(newNote);
});

// REPLACE
router.put('/:noteId', async (req, res) => {
  const { noteId } = req.params;
  const { text }  = req.body;
  const notes = await readNotes();
  const idx = notes.findIndex(n => n.noteId === noteId);
  if (idx === -1) return res.status(404).send('Not found');
  notes[idx].text = text;
  await writeNotes(notes);
  res.json(notes[idx]);
});

// DELETE
router.delete('/:noteId', async (req, res) => {
  const { noteId } = req.params;
  const notes = await readNotes();
  const filtered = notes.filter(n => n.noteId !== noteId);
  if (notes.length === filtered.length) return res.status(404).send('Not found');
  await writeNotes(filtered);
  res.sendStatus(204);
});

export default router;