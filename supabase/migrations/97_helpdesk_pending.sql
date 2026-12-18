-- ============================================================
-- 97: Helpdesk dapat membuat tiket internal berstatus PENDING (Dijeda)
-- tanpa persetujuan PM. PM diberi tahu dan bisa langsung menugaskan
-- teknisi dari status PENDING (PENDING -> SCHEDULED).
-- Alasan pending wajib diisi di form (disimpan di aktivitas tiket).
-- ============================================================

-- ── 1. validate_transition: PM boleh menugaskan dari PENDING ──
CREATE OR REPLACE FUNCTION validate_transition(p_role text, p_from text, p_to text)
RETURNS boolean
LANGUAGE plpgsql STABLE
AS $$
BEGIN
  -- p_from NULL = pembuatan tiket baru
  IF p_from IS NULL THEN
    RETURN p_role IN ('helpdesk', 'pm');
  END IF;
  -- no-op: tidak ada perubahan status
  IF p_from = p_to THEN
    RETURN true;
  END IF;

  IF p_role = 'helpdesk' THEN
    RETURN
      (p_to IN ('VOID', 'DUPLICATE')
        AND p_from NOT IN ('CLOSED', 'VOID', 'DUPLICATE'))
      OR (p_from = 'NEW' AND p_to = 'OPEN')
      OR (p_from = 'OPEN' AND p_to IN ('UNASSIGNED', 'RESOLVED', 'CLOSED'))
      OR (p_from = 'RESOLVED' AND p_to IN ('CLOSED', 'WORKING')) -- rework (alasan wajib)
      OR (p_from = 'CLOSED' AND p_to IN ('OPEN', 'WORKING'))     -- reopen
      OR (p_from = 'WORKING' AND p_to IN ('UNASSIGNED', 'CLOSED')); -- tindak lanjut reopen/rework
  END IF;

  IF p_role = 'pm' THEN
    RETURN
      (p_from = 'UNASSIGNED' AND p_to = 'SCHEDULED')
      OR (p_from = 'SCHEDULED' AND p_to IN ('UNASSIGNED', 'SCHEDULED'))
      OR (p_from = 'EN_ROUTE' AND p_to IN ('UNASSIGNED', 'SCHEDULED')) -- re-assign
      OR (p_from = 'WORKING' AND p_to IN ('UNASSIGNED', 'PENDING'))
      OR (p_from = 'PENDING' AND p_to IN ('WORKING', 'SCHEDULED')); -- lanjut kerja / tugaskan
  END IF;

  IF p_role = 'teknisi' THEN
    RETURN
      (p_from = 'SCHEDULED' AND p_to = 'EN_ROUTE')
      OR (p_from = 'EN_ROUTE' AND p_to IN ('WORKING', 'PENDING'))
      OR (p_from = 'WORKING' AND p_to IN ('RESOLVED', 'PENDING'))
      OR (p_from = 'PENDING' AND p_to = 'WORKING');
  END IF;

  RETURN false;
END $$;

-- ── 2. create_internal_ticket: PENDING -> beri tahu PM ──
CREATE OR REPLACE FUNCTION create_internal_ticket(
  p_code text, p_customer text, p_company text, p_site text, p_unit text,
  p_status text, p_priority text, p_description text,
  p_activity_action text, p_activity_details text,
  p_category text DEFAULT NULL, p_location text DEFAULT NULL, p_photo_url text DEFAULT NULL
) RETURNS tickets
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_role text;
  v_row tickets;
  v_user_customer_id uuid;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'unauthorized'; END IF;
  SELECT role INTO v_role FROM users WHERE id = v_uid;

  -- Customer bisa buat tiket baru dengan status NEW
  IF v_role = 'customer' THEN
    IF p_status <> 'NEW' THEN
      RAISE EXCEPTION 'customer can only create NEW tickets';
    END IF;
  ELSIF NOT validate_transition(v_role, NULL, p_status) THEN
    RAISE EXCEPTION 'forbidden: role % cannot create ticket', v_role;
  END IF;

  -- Customer: pilih site hanya dari yang di-mapped
  IF v_role = 'customer' THEN
    SELECT customer_id INTO v_user_customer_id FROM users WHERE id = v_uid;
    IF v_user_customer_id IS NOT NULL THEN
      IF NOT EXISTS (
        SELECT 1 FROM customer_sites_mapping csm
        JOIN sites s ON csm.site_id = s.id
        WHERE csm.customer_id = v_user_customer_id AND s.name = p_site
      ) THEN
        RAISE EXCEPTION 'site tidak tersedia untuk akun Anda';
      END IF;
    END IF;
  END IF;

  INSERT INTO tickets
    (code, customer, company, site, unit, status, priority, description, category, location, photo_url, created_by, created_by_user_id)
  VALUES
    (p_code, p_customer, p_company, p_site, p_unit, p_status, p_priority, p_description, p_category, p_location, p_photo_url, v_uid, v_uid)
  RETURNING * INTO v_row;

  INSERT INTO activities (ticket_id, user_id, user_name, action, details)
  VALUES (v_row.id, v_uid, COALESCE((SELECT full_name FROM users WHERE id = v_uid), ''),
          p_activity_action, p_activity_details);

  IF p_status = 'PENDING' THEN
    PERFORM notify_role('pm', 'Tiket baru: ' || v_row.code,
      'Tiket ' || v_row.code || ' dibuat dalam status Dijeda.');
  ELSIF p_status = 'UNASSIGNED' THEN
    PERFORM notify_role('pm', 'Tiket baru: ' || v_row.code,
      'Tiket ' || v_row.code || ' siap dijadwalkan.');
  ELSIF v_role <> 'helpdesk' THEN
    PERFORM notify_role('helpdesk', 'Tiket baru: ' || v_row.code,
      'Tiket ' || v_row.code || ' menunggu validasi.');
  END IF;
  RETURN v_row;
END $$;

-- ── Self-check ──
DO $$
BEGIN
  IF NOT validate_transition('pm', 'PENDING', 'SCHEDULED') THEN
    RAISE EXCEPTION 'FAIL: pm PENDING -> SCHEDULED harus diizinkan';
  END IF;
  IF NOT validate_transition('helpdesk', NULL, 'PENDING') THEN
    RAISE EXCEPTION 'FAIL: helpdesk harus bisa membuat tiket PENDING';
  END IF;
  IF validate_transition('teknisi', 'PENDING', 'SCHEDULED') THEN
    RAISE EXCEPTION 'FAIL: teknisi tidak boleh PENDING -> SCHEDULED';
  END IF;
END $$;
