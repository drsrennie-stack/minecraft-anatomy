import { TILES } from './textures.js';
const T = n => TILES.indexOf(n);
// id: name, tiles [top, side, bottom], flags, plain-language definition shown on hover or focus.
export const BLOCKS = [
  null,
  { name:'Epithelium', tiles:[T('epiTop'),T('epiSide'),T('dense')], color:'#e8a48f',
    def:'Sheets of tightly packed cells that cover body surfaces and line body cavities. In SomaForge it forms the ground surface, like the epidermis of skin.' },
  { name:'Dense connective tissue', tiles:[T('dense'),T('dense'),T('dense')], color:'#d9b99b',
    def:'Tissue packed with collagen fibers. It forms tendons, ligaments, and the dermis of the skin.' },
  { name:'Compact bone', tiles:[T('compact'),T('compact'),T('compact')], color:'#efe6d2',
    def:'The dense outer layer of bone, built from osteons: rings of bone matrix around a central canal.' },
  { name:'Spongy bone', tiles:[T('spongy'),T('spongy'),T('spongy')], color:'#c8706a',
    def:'A lattice of thin bony plates called trabeculae. In many bones its spaces hold red bone marrow.' },
  { name:'Hyaline cartilage', tiles:[T('hyaline'),T('hyaline'),T('hyaline')], color:'#b9d2de',
    def:'Smooth, glassy cartilage. It covers the ends of bones in joints and forms the rings of the trachea.' },
  { name:'Skeletal muscle', tiles:[T('skeletal'),T('skeletal'),T('skeletal')], color:'#b8363d',
    def:'Striated, voluntary muscle made of long fibers, each with many nuclei.' },
  { name:'Cardiac muscle', tiles:[T('cardiac'),T('cardiac'),T('cardiac')], color:'#9e2a3a',
    def:'Striated, involuntary muscle of the heart wall. Its cells branch and join at intercalated discs.' },
  { name:'Smooth muscle', tiles:[T('smooth'),T('smooth'),T('smooth')], color:'#d9727a',
    def:'Non-striated, involuntary muscle made of spindle-shaped cells. It lines the walls of hollow organs and blood vessels.' },
  { name:'Adipose tissue', tiles:[T('adipose'),T('adipose'),T('adipose')], color:'#f6e3a0',
    def:'Connective tissue made of fat-storing cells. It stores energy, insulates, and cushions organs.' },
  { name:'Nerve fiber', tiles:[T('nerveTop'),T('nerveSide'),T('nerveTop')], color:'#e7d27a',
    def:'Axons wrapped in myelin, which speeds up signal conduction. The small gaps in the myelin are nodes of Ranvier.' },
  { name:'Dendrite canopy', tiles:[T('dendrite'),T('dendrite'),T('dendrite')], color:'#b99be0', cutout:true,
    def:'Dendrites are the branching processes of a neuron that receive incoming signals.' },
  { name:'Blood', tiles:[T('blood'),T('blood'),T('blood')], color:'#c2262e',
    def:'A fluid connective tissue: red blood cells, white blood cells, and platelets suspended in plasma.' },
  { name:'Elastic cartilage', tiles:[T('elastic'),T('elastic'),T('elastic')], color:'#a9bfcb',
    def:'Cartilage with many elastic fibers, so it bends and springs back. It shapes the external ear and the epiglottis.' },
  { name:'Fibrocartilage', tiles:[T('fibro'),T('fibro'),T('fibro')], color:'#d8d0c0',
    def:'Tough cartilage with thick bundles of collagen. It is found in intervertebral discs and the pubic symphysis.' },
  { name:'Golden Osteon', tiles:[T('golden'),T('golden'),T('golden')], color:'#d8a93f', rare:true, glow:1.5,
    def:'A rare reward block. An osteon is the basic structural unit of compact bone.' },
  { name:'Purkinje Crystal', tiles:[T('purkinje'),T('purkinje'),T('purkinje')], color:'#2a8f9a', rare:true, glow:1.5,
    def:'A rare reward block named for Purkinje cells, the large, heavily branched neurons of the cerebellum.' },
  { name:'Pacemaker Core', tiles:[T('sanode'),T('sanode'),T('sanode')], color:'#c43a5a', rare:true, glow:1.5,
    def:'A rare reward block inspired by the sinoatrial (SA) node, the heart\'s natural pacemaker.' },
  { name:'Basement membrane', tiles:[T('basement'),T('basement'),T('basement')], color:'#4a4058', unbreakable:true,
    def:'A thin layer that anchors epithelium to the connective tissue beneath it. Here it is the floor of the world and cannot be broken.' },
  { name:'Plasma', tiles:[T('plasma'),T('plasma'),T('plasma')], color:'#f0c66a', liquid:true,
    def:'The liquid part of blood. It is mostly water carrying proteins, nutrients, hormones, and wastes.' },
];
export const B = { AIR:0, EPI:1, DENSE:2, COMPACT:3, SPONGY:4, HYALINE:5, SKEL:6, CARDIAC:7, SMOOTH:8, ADIPOSE:9,
  NERVE:10, DENDRITE:11, BLOOD:12, ELASTIC:13, FIBRO:14, GOLDEN:15, PURKINJE:16, PACER:17, BASEMENT:18, PLASMA:19 };
export const RARES = [B.GOLDEN, B.PURKINJE, B.PACER];

export const isSolid = id => id>0 && !BLOCKS[id].liquid;
export const isOpaque = id => id>0 && !BLOCKS[id].liquid && !BLOCKS[id].cutout;

// Which block a topic rewards. Matches on words in the topic title and id.
const MAP = [
  [/heart|cardiac|myocard|valve|ecg|electrocardio/, [B.CARDIAC]],
  [/blood|hemat|hemostas|erythro|leuko|vessel|vascular|circulat|lymph|immune/, [B.BLOOD]],
  [/joint|articul|synovial/, [B.HYALINE, B.FIBRO]],
  [/cartilage|respir|lung|trachea|larynx|gas exchange|ventilat/, [B.HYALINE, B.ELASTIC]],
  [/vertebr|spine|disc/, [B.FIBRO, B.COMPACT]],
  [/bone|skelet|skull|cran|osse|ossif|limb|pelvi|thora|girdle|appendic|axial/, [B.COMPACT, B.SPONGY]],
  [/smooth|digest|stomach|intestin|gi\b|gut|urinar|renal|kidney|bladder|reprod|uter|accessory organ/, [B.SMOOTH]],
  [/muscle|muscul|contraction|motor unit|sarcomere/, [B.SKEL]],
  [/nerv|neur|brain|spinal|cord|sens|synap|reflex|autonomic|electrical|potential|signal|eye|ear|vision|hearing|mening|csf|endocrin|hormone|pituitar/, [B.NERVE, B.DENDRITE]],
  [/epithel|integument|skin|membrane structure/, [B.EPI]],
  [/adipose|metabol|energy|nutrition|lipid/, [B.ADIPOSE]],
  [/connective|tissue/, [B.DENSE, B.ADIPOSE]],
];
const DEFAULTS = [B.DENSE, B.COMPACT, B.SKEL, B.EPI, B.ADIPOSE, B.SMOOTH];
export function topicBlocks(title, id, index){
  const s = (title + ' ' + id).toLowerCase();
  for (const [re, ids] of MAP) if (re.test(s)) return ids;
  return [DEFAULTS[index % DEFAULTS.length]];
}
