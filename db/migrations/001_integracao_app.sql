-- Migração para bancos criados antes da integração da interface.
-- Execute uma vez conectado ao schema configurado em DB_NAME no .env.
ALTER TABLE tarefa MODIFY COLUMN chave_idempotencia VARCHAR(100) NULL;
ALTER TABLE tarefa ADD COLUMN arquivada_em TIMESTAMP NULL;
ALTER TABLE tarefa ADD COLUMN pasta VARCHAR(30) NOT NULL DEFAULT 'universidade';

CREATE TABLE IF NOT EXISTS tarefa_calendario (
    id_tarefa BIGINT NOT NULL,
    data DATE NOT NULL,
    PRIMARY KEY (id_tarefa, data),
    CONSTRAINT fk_tarefa_calendario_tarefa FOREIGN KEY (id_tarefa)
        REFERENCES tarefa (id_tarefa) ON DELETE CASCADE
) ENGINE = InnoDB;
