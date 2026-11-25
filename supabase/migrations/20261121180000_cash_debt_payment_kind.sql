-- New till movement. Added in its own migration so the next migration can use the value.
alter type public.till_movement_kind add value if not exists 'cash_debt_payment';
