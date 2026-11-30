ALTER TABLE money_records RENAME TO money_records_v18;
CREATE TABLE money_records (
 project_ref TEXT NOT NULL,user_id TEXT NOT NULL,kind TEXT NOT NULL CHECK(kind IN('account','transfer','installment')),id TEXT NOT NULL,
 payload TEXT NOT NULL,PRIMARY KEY(project_ref,user_id,kind,id)
);
INSERT INTO money_records SELECT * FROM money_records_v18;
DROP TABLE money_records_v18;
CREATE VIEW installment_schedule AS
 WITH RECURSIVE numbers(n) AS (SELECT 0 UNION ALL SELECT n+1 FROM numbers WHERE n<119),
 parts AS (SELECT r.project_ref,r.user_id,r.id,r.payload,n,
 date(json_extract(payload,'$.firstDate'),'start of month','+'||n||' months') AS month_start
 FROM money_records r JOIN numbers ON n<json_extract(payload,'$.count') WHERE r.kind='installment')
 SELECT project_ref,user_id,id,n+1 AS installment_number,
 date(month_start,'+'||(min(CAST(strftime('%d',json_extract(payload,'$.firstDate')) AS INTEGER),CASE WHEN strftime('%m',month_start)='12' THEN 31 ELSE CAST(strftime('%d',date(month_start,'+1 month','-1 day')) AS INTEGER) END)-1)||' days') AS entry_date,
 CAST(json_extract(payload,'$.amountCents') AS INTEGER)/CAST(json_extract(payload,'$.count') AS INTEGER)
 + CASE WHEN n<CAST(json_extract(payload,'$.amountCents') AS INTEGER)%CAST(json_extract(payload,'$.count') AS INTEGER) THEN 1 ELSE 0 END AS amount_cents,
 json_extract(payload,'$.title') AS title,json_extract(payload,'$.category') AS category,
 json_extract(payload,'$.accountId') AS account_id,json_extract(payload,'$.entryDate') AS purchase_date,
 json_extract(payload,'$.voided') AS voided FROM parts;
DROP VIEW finance_reporting_entries;
CREATE VIEW finance_reporting_entries AS
 SELECT f.* FROM finance_entries f LEFT JOIN money_details d
 ON d.project_ref=f.project_ref AND d.user_id=f.user_id AND d.id=f.id WHERE coalesce(json_extract(d.payload,'$.voided'),0)=0
 UNION ALL SELECT id||':'||installment_number,project_ref,user_id,'expense',title,category,amount_cents,entry_date,purchase_date
 FROM installment_schedule WHERE voided=0;
