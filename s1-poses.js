window.CareBot = window.CareBot || {};

// Generated with Codex using tools/fit_s1_poses.py and the supplied URDF.
// Angles are radians, in the actual arm joint order 1 through 7.
CareBot.s1Poses = {
  right: {
    rest: [-.34852, -.32581, .76451, .78067, .80608, .23371, -.00375],
    hover: [.08027, -.23584, .99603, .91260, .78421, .63239, -.05276],
    pick: [.43087, .03513, 1.09814, .21834, .68413, .64427, -.04989],
    carry: [-.05848, -.36485, 1.06129, 1.24143, .76410, .72701, -.07442],
    offer: [.51384, -.02264, 1.13447, .43682, .67366, .54022, -.06572]
  },
  left: [.37639, -.36487, -.75836, .81077, -.82326, .24898, -.00648]
};
