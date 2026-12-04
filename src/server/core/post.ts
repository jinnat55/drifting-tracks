import { reddit } from '@devvit/web/server';
import { dailySeed } from '../../shared/engine';

export const createPost = async () => {
  return await reddit.submitCustomPost({
    title: `Tracks in the snow — ${dailySeed(new Date())}`,
  });
};
