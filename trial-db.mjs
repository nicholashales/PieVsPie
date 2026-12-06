// Map only voting tables to the trial ledger. Registered pairings and security remain real.
export const trialDatabase = db => ({
  prepare(sql) {
    return db.prepare(sql.replace(/\b(battle_pairs|judge_events|current_judges|counted_judges)\b/g, 'trial_$1'));
  },
  batch(statements) { return db.batch(statements); }
});
