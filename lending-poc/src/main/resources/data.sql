INSERT INTO customer_profile (
    customer_id,
    customer_name,
    email,
    status,
    blacklist_flag,
    risk_tier,
    notes
) VALUES
    ('CUST-ALICE', 'Alice Nguyen', 'alice@example.com', 'ACTIVE', FALSE, 'LOW', 'Strong repayment history'),
    ('CUST-BOB', 'Bob Tran', 'bob@example.com', 'ACTIVE', FALSE, 'MEDIUM', 'Existing debt requires manual exposure review'),
    ('CUST-BLOCKED', 'Blocked Customer', 'blocked@example.com', 'BLOCKED', TRUE, 'HIGH', 'Blacklisted in external compliance database'),
    ('CUST-REVIEW', 'Review Candidate', 'review@example.com', 'ACTIVE', FALSE, 'MEDIUM', 'Known customer with elevated outstanding exposure')
ON CONFLICT (customer_id) DO NOTHING;

INSERT INTO customer_exposure (
    customer_id,
    existing_loan_count,
    outstanding_exposure,
    exposure_limit
) VALUES
    ('CUST-ALICE', 0, 5000, 120000),
    ('CUST-BOB', 3, 95000, 100000),
    ('CUST-BLOCKED', 1, 15000, 50000),
    ('CUST-REVIEW', 2, 70000, 75000)
ON CONFLICT (customer_id) DO NOTHING;
