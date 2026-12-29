/**
 * What comes in softly: a share that goes from nothing to one over so many milliseconds as it is asked for, once a picture. No picture takes more than 50 of them, for the first drawn with
 * new programs may take long, but in twice the time it is there however slow they are: on a phone whose pictures took a third of a second each, two gardens lay over one another for seconds.
 */
export const softly = (time: number) => {
  let [share, at, from] = [0, Infinity, Infinity];
  return () => {
    const now = performance.now();
    from = Math.min(from, now);
    share = Math.min(1, share + Math.min(50, Math.max(0, now - at)) / time);
    if (now - from >= 2 * time) share = 1;
    at = now;
    return share * share * (3 - 2 * share);
  };
};
