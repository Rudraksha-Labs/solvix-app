-- Ticket 42 (story 256; decision 132): a support ticket and its messages are never deleted, so
-- support stays traceable. The database itself refuses DELETE and TRUNCATE on both tables.
CREATE FUNCTION "support_never_deleted"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
	RAISE EXCEPTION 'support tickets and their messages are never deleted';
END;
$$;
--> statement-breakpoint
CREATE TRIGGER "support_tickets_never_deleted" BEFORE DELETE ON "support_tickets" FOR EACH ROW EXECUTE FUNCTION "support_never_deleted"();
--> statement-breakpoint
CREATE TRIGGER "support_tickets_never_truncated" BEFORE TRUNCATE ON "support_tickets" FOR EACH STATEMENT EXECUTE FUNCTION "support_never_deleted"();
--> statement-breakpoint
CREATE TRIGGER "ticket_messages_never_deleted" BEFORE DELETE ON "ticket_messages" FOR EACH ROW EXECUTE FUNCTION "support_never_deleted"();
--> statement-breakpoint
CREATE TRIGGER "ticket_messages_never_truncated" BEFORE TRUNCATE ON "ticket_messages" FOR EACH STATEMENT EXECUTE FUNCTION "support_never_deleted"();
