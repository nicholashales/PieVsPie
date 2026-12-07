import {storedReplay} from './championship-replay.js';

export default {
  async scheduled(_event, env) {
    const pending = await env.DB.prepare(
      'SELECT frame_id FROM btl_history WHERE ratings IS NULL LIMIT 1'
    ).first();
    if (pending) await storedReplay(env.DB);
  }
};
