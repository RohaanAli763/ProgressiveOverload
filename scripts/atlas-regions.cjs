// Atlas V4 uses metres, +Y up and +Z facing the camera. Work in the
// sculpt's original units (one percent of standing height, depth positive
// toward the back). Positive signed margins own the corresponding surface.
const { abs, min, max } = Math;
function blend(a, b, t) {
  const f = min(1, max(0, t));
  return a + (b - a) * f * f * (3 - 2 * f);
}
const rounded = (a, b, r = .62) => min(a,b) - max(r - abs(a-b), 0) ** 2 / (4*r);

function atlasScores(x, y, z) {
  const a = abs(x) / .0188, h = y / .0188, d = -z / .0188;
  const rear = (d + 4.5) / 6;
  // Follow the narrowing gap between torso and humerus, then the two
  // separate anterior/posterior deltoid folds around the shoulder cap.
  const pit = blend(12.25, 10.24, (h - 66)/7);
  const frontCap = max(8.35,9.4 - .32 * (h - 78));
  const rearCap = 9.55 + .69 * (81-h) + .046 * (81-h) ** 2;
  const capEdge = blend(frontCap, max(9.2,rearCap), rear);
  const arm = a - blend(pit, min(capEdge,11.6), (h-72)/5);
  const u = a - 14.8 + .29*(h-71);
  const shoulder = min(arm, h - 74.65 + .47*max(-1.45,u) - .13*max(-1.45,u)**2);
  const elbow = h - 65.4 - .15*(a-16) ** 2 + .20*(d+.6);
  const flexor = -d - .37 - .17*(h-70);
  const wrist = h-51.9-.21*(a-16.8);
  // Neck and collar, rib cage, pec shelf, rectus sheath and iliac crest.
  const neck = blend(81.25+.13*a, 85.35-.22*a, rear);
  const cap = min(shoulder, 85.65-h);
  const trunk = min(-arm, neck-h);
  const shelf = h - 72.85 - .058*(min(a,8.85)-4.1)**2;
  const rib = d + blend(1.08,1.86,(h-59)/11);
  const front = min(-rib, -shelf);
  const sheath = max(.98,3.52+.054*(h-66)-.015*(h-66)**2) - a;
  const pelvis = h - (53.85+.21*a+.057*a*a);
  const chest = min(trunk,shelf,-rib);
  // V4's posterior landmarks from atlas_back.py. The lower tip of the
  // trapezius meets the erectors between the two sweeping lat borders.
  const trap = .24+.31*(h-68)+.018*(h-68)**2-a;
  const axilla = (h-72.9-.54*(a-5)-.068*(a-6)**2)*.78;
  const lumbar = a-(1.92+.20*(h-61)-.0075*(h-61)**2);
  const crest = h-(57.35+.88*a-.058*a*a);
  const upper = -rounded(-trap,-axilla,.9);
  const posterior = min(trunk, rib);
  const back = min(posterior,crest);
  // Keep the hip crease, the knee and the narrow Achilles neutral.
  const butt = h-48.7-.12*a-.048*(a-4)**2;
  const glute = min(-arm,-crest,rib,butt);
  const thigh = min(blend(46.2+1.15*a,56,(d+4)/3.65)-h, -glute, 11.45-a,
    h-30.45-.18*(a-7.9)**2);
  const quad = -d-1.52-.15*(h-42);
  const calf = min(12.7-a, h-8.1-.19*(a-8.5)**2, 27.65-h-.20*(a-8.2)**2);
  const regions = new Map([
    ['shoulders',cap],
    ['biceps',min(arm,-cap,elbow,flexor,81-h)],
    ['triceps',min(arm,-cap,elbow,-flexor,81-h)],
    ['forearms',min(arm,-elbow,wrist)],
    ['chest',chest],
    ['abs',min(trunk,front,sheath,pelvis)],
    ['obliques',min(trunk,front,-sheath,pelvis)],
    ['upper-back',min(back,upper)],
    ['lats',min(back,-upper,lumbar)],
    ['lower-back',min(back,-upper,-lumbar)],
    ['glutes',glute],
    ['quads',min(thigh,quad,a-.88)],
    ['hamstrings',min(thigh,-quad,-butt,a-.88)],
    ['calves',calf],
  ]);
  regions.set('neutral', -max(...regions.values()));
  return regions;
}

module.exports = { atlasScores };
