-- Moderation: takedown hides a concept everywhere without deleting it. One flag per device per concept.
ALTER TABLE concept ADD COLUMN hidden INTEGER NOT NULL DEFAULT 0;
ALTER TABLE flag ADD COLUMN device_hash TEXT;
CREATE UNIQUE INDEX idx_flag_device ON flag(concept_id, device_hash);
