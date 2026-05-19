CREATE TABLE IF NOT EXISTS customer_profile (
    customer_id VARCHAR(64) PRIMARY KEY,
    customer_name VARCHAR(255) NOT NULL,
    email VARCHAR(255),
    status VARCHAR(64) NOT NULL,
    blacklist_flag BOOLEAN NOT NULL DEFAULT FALSE,
    risk_tier VARCHAR(32) NOT NULL,
    notes VARCHAR(500),
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS customer_exposure (
    customer_id VARCHAR(64) PRIMARY KEY REFERENCES customer_profile(customer_id),
    existing_loan_count INTEGER NOT NULL DEFAULT 0,
    outstanding_exposure BIGINT NOT NULL DEFAULT 0,
    exposure_limit BIGINT NOT NULL DEFAULT 100000,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS loan_application_record (
    process_instance_key VARCHAR(64) PRIMARY KEY,
    customer_id VARCHAR(64) NOT NULL,
    customer_name VARCHAR(255),
    applicant_user_id VARCHAR(64),
    applicant_username VARCHAR(128),
    applicant_display_name VARCHAR(255),
    applicant_email VARCHAR(255),
    requested_loan_amount BIGINT,
    current_status VARCHAR(64) NOT NULL,
    customer_status VARCHAR(64),
    blacklist_flag BOOLEAN,
    existing_loan_count INTEGER,
    outstanding_exposure BIGINT,
    db_risk_tier VARCHAR(32),
    decision_result VARCHAR(64),
    final_decision VARCHAR(64),
    approval_reference VARCHAR(64),
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS loan_application_audit (
    id BIGSERIAL PRIMARY KEY,
    process_instance_key VARCHAR(64) NOT NULL,
    event_type VARCHAR(64) NOT NULL,
    status_after_event VARCHAR(64) NOT NULL,
    actor_type VARCHAR(64) NOT NULL,
    actor_id VARCHAR(128),
    actor_name VARCHAR(255),
    details_json TEXT,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_loan_application_audit_process_key
    ON loan_application_audit (process_instance_key, created_at);
