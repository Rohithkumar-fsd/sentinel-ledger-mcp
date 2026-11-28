ALTER TABLE spring_ai_chat_memory
    ADD COLUMN IF NOT EXISTS sequence_id BIGINT;

WITH ordered AS (
    SELECT ctid,
           ROW_NUMBER() OVER (PARTITION BY conversation_id ORDER BY "timestamp" ASC) AS seq
    FROM spring_ai_chat_memory
)
UPDATE spring_ai_chat_memory t
SET sequence_id = o.seq
FROM ordered o
WHERE t.ctid = o.ctid
  AND t.sequence_id IS NULL;

ALTER TABLE spring_ai_chat_memory
    ALTER COLUMN sequence_id SET NOT NULL;

DROP INDEX IF EXISTS spring_ai_chat_memory_conversation_id_timestamp_idx;

CREATE INDEX IF NOT EXISTS spring_ai_chat_memory_conversation_id_sequence_idx
    ON spring_ai_chat_memory(conversation_id, sequence_id);