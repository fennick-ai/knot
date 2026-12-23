// Level definitions. Starting diagrams are generated from seeds by legal random drags (core.js K.scramble).
(function (G) {
  const L = {};
  L.untie = [
    { id: 'u1', t: 'Slack', b: 'A loop that got itself into a few crossings. Drag the rope until none are left.', seed: 11, lo: 2, hi: 3 },
    { id: 'u2', t: 'Kink', b: 'Little loops (one crossing) are Reidemeister I: they just shake out.', seed: 21, lo: 3, hi: 5 },
    { id: 'u3', t: 'Tangle', b: 'Slide one strand across another where it is on top the whole way (Reidemeister II).', seed: 33, lo: 5, hi: 7 },
    { id: 'u4', t: 'Cat’s cradle', b: 'Sometimes you need to pass a strand over a crossing: Reidemeister III.', seed: 44, lo: 6, hi: 9 },
    { id: 'u5', t: 'Bird’s nest', b: 'A real tangle, but it is still just a circle in disguise. Try Pull taut between moves.', seed: 57, lo: 8, hi: 11 },
    { id: 'u6', t: 'Fishing line', b: 'Use Lift over or Tuck under to put a strand on top before you slide it across another.', seed: 62, lo: 10, hi: 13 },
    { id: 'u7', t: 'Headphones', b: 'Every pair of earbuds, ever.', seed: 73, lo: 12, hi: 15 },
    { id: 'u8', t: 'Gordian', b: 'Alexander cut it. You may not.', seed: 85, lo: 14, hi: 17 }
  ];
  // simplify: tangled real knot; get it down to its minimal crossing number
  L.simplify = [
    { id: 's1', t: 'Trefoil, tangled', b: 'This is a knot, not an unknot. Reduce it to its three essential crossings.', knot: '3_1', seed: 3, lo: 6, hi: 8, goal: 3 },
    { id: 's2', t: 'Figure-eight, tangled', b: 'A knot with four crossings that cannot be reduced further.', knot: '4_1', seed: 14, lo: 7, hi: 9, goal: 4 },
    { id: 's3', t: 'Cinquefoil, tangled', b: 'Five crossings is all it needs.', knot: '5_1', seed: 9, lo: 8, hi: 10, goal: 5 },
    { id: 's4', t: 'Stevedore, tangled', b: 'Six crossings, and sneaky: its determinant is 9.', knot: '6_1', seed: 5, lo: 9, hi: 11, goal: 6 },
    { id: 's5', t: 'Square knot, tangled', b: 'A trefoil joined to its mirror. Six crossings is the least.', knot: 'sq', seed: 8, lo: 9, hi: 11, goal: 6 },
    { id: 's6', t: 'Three-twist, tangled', b: 'Its braid picture has 6 crossings but the knot only needs 5.', knot: '5_2', seed: 19, lo: 9, hi: 11, goal: 5 }
  ];
  // tie: start from a loop, make the named knot
  L.tie = [
    { id: 't0', t: 'Warm-up: a curl', b: 'Drag one point of the loop across another part of the rope to make exactly one crossing.', cross: 1, seed: 1 },
    { id: 't0b', t: 'Warm-up: a bigon', b: 'Push one strand over another, all the way across, to leave exactly two crossings.', cross: 2, seed: 3 },
    { id: 't1', t: 'Tie a trefoil', b: 'Fold the loop so it crosses itself three times, then use Swap crossing to make the over/under alternate. Swapping is the one move that breaks the rope rule: it is how you pass the rope through itself.', goal: '3_1', seed: 2 },
    { id: 't2', t: 'Tie a figure-eight', b: 'Four crossings, alternating over-under all the way round. The Jones polynomial on the right tells you when you have it.', goal: '4_1', seed: 4 },
    { id: 't3', t: 'Tie a cinquefoil', b: 'Five crossings. Wind the loop twice round itself, then alternate.', goal: '5_1', seed: 6 },
    { id: 't4', t: 'Tie a granny knot', b: 'Two trefoils of the same handedness side by side.', goal: 'gr', seed: 8 },
    { id: 't5', t: 'Tie a square knot', b: 'Two trefoils of opposite handedness. Same crossings as the granny, different knot.', goal: 'sq', seed: 12 }
  ];
  // mystery: knotted or not? instruments cost stars
  L.mystery = [
    { id: 'm1', t: 'Mystery 1', seed: 101, knot: '0_1', lo: 5, hi: 7 },
    { id: 'm2', t: 'Mystery 2', seed: 102, knot: '3_1', lo: 6, hi: 8 },
    { id: 'm3', t: 'Mystery 3', seed: 103, knot: '0_1', lo: 8, hi: 10 },
    { id: 'm4', t: 'Mystery 4', seed: 104, knot: '4_1', lo: 8, hi: 10 },
    { id: 'm5', t: 'Mystery 5', seed: 105, knot: '0_1', lo: 10, hi: 13 },
    { id: 'm6', t: 'Mystery 6', seed: 106, knot: '6_3', lo: 9, hi: 11 }
  ];
  L.facts = {
    '0_1': 'Unknotted all along.',
    '3_1': 'A trefoil. Three-colourable, which no unknot is.',
    '4_1': 'A figure-eight knot. Not three-colourable, but its Jones polynomial still gives it away.',
    '6_3': 'Knot 6₃: its determinant is 13. Neither 3-colouring nor the determinant being 1 would tell you the truth; the Jones polynomial would.'
  };
  G.LEVELS = L;
})(window);
