--liquibase formatted sql

--changeset intervia:1
CREATE TABLE workspace (
    owner uuid PRIMARY KEY,
    revision bigint NOT NULL DEFAULT 0,
    preferences jsonb NOT NULL DEFAULT '{}',
    vocabulary jsonb NOT NULL DEFAULT '{}'
);
CREATE TABLE catalogue (
    id uuid PRIMARY KEY,
    name text NOT NULL,
    details jsonb NOT NULL DEFAULT '{}'
);
CREATE UNIQUE INDEX catalogue_name ON catalogue(lower(trim(name)));
CREATE TABLE entry (
    owner uuid NOT NULL REFERENCES workspace,
    id uuid NOT NULL,
    kind text NOT NULL CHECK (kind IN ('company','application','stage','contact')),
    parent uuid,
    parent_kind text GENERATED ALWAYS AS
        (CASE kind WHEN 'application' THEN 'company' WHEN 'stage' THEN 'application' END) STORED,
    position int NOT NULL,
    fields jsonb NOT NULL,
    catalog_id uuid REFERENCES catalogue,
    PRIMARY KEY (owner,id),
    UNIQUE(owner,id,kind),
    UNIQUE(owner,catalog_id),
    CHECK ((kind IN ('application','stage')) = (parent IS NOT NULL)),
    CHECK (kind='company' OR catalog_id IS NULL),
    CHECK (length(trim(fields->>'name')) > 0 AND jsonb_exists(fields,'name')),
    FOREIGN KEY(owner,parent,parent_kind) REFERENCES entry(owner,id,kind) ON DELETE CASCADE
);
CREATE INDEX entry_order ON entry(owner,parent,position);
CREATE INDEX entry_status ON entry(owner,kind,(fields->>'status'));
CREATE INDEX entry_dates ON entry(owner,(fields->>'date'));
CREATE UNIQUE INDEX personal_company_name ON entry(owner,lower(trim(fields->>'name'))) WHERE kind='company';
CREATE TABLE contact_link (
    owner uuid NOT NULL,
    record_id uuid NOT NULL,
    contact_id uuid NOT NULL,
    contact_kind text NOT NULL DEFAULT 'contact' CHECK (contact_kind='contact'),
    PRIMARY KEY(owner,record_id,contact_id),
    FOREIGN KEY(owner,record_id) REFERENCES entry(owner,id) ON DELETE CASCADE,
    FOREIGN KEY(owner,contact_id,contact_kind) REFERENCES entry(owner,id,kind) ON DELETE CASCADE
);
CREATE TABLE submission (
    owner uuid NOT NULL,
    company_id uuid NOT NULL,
    proposed_name text NOT NULL,
    state text NOT NULL CHECK(state IN ('pending','approved','rejected')),
    reviewed_at timestamptz,
    PRIMARY KEY(owner,company_id),
    FOREIGN KEY(owner,company_id) REFERENCES entry(owner,id) ON DELETE CASCADE
);
CREATE TABLE receipt (
    owner uuid REFERENCES workspace,
    request_id uuid NOT NULL,
    applied_at timestamptz DEFAULT now(),
    PRIMARY KEY(owner,request_id)
);
