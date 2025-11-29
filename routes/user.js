const express = require("express");
const router = express.Router();
const { supabase } = require("../utils/supabase");


router.post("/details", async (req, res) => {


  try {
    const { userId } = req.body;

    const { data, error, status } = await supabase
      .from("users")
      .select("*")
      .eq("id", userId)
      .maybeSingle();

    if (error) {
      console.error("Supabase query failed:", {
        message: error.message,
        code: error.code,
        details: error.details,
      });
      return res.status(status || 500).json({ error: error.message });
    }

    return res.status(200).json({ data });
  } catch (err) {
    console.error("[FATAL] Unexpected error in /details route:", err);
    return res.status(500).json({ error: String(err?.message || err) });
  }
});

module.exports = router;
