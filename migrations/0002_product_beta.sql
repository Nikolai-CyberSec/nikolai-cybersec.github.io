-- Android keeps its existing waitlist. All other waitlists deduplicate within each product.
CREATE TABLE IF NOT EXISTS product_beta (
  product TEXT NOT NULL CHECK (product IN ('security-lab-ios', 'security-lab-network', 'core-one-study')),
  email TEXT COLLATE NOCASE NOT NULL CHECK (length(email) BETWEEN 5 AND 254),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (product, email)
) WITHOUT ROWID;
