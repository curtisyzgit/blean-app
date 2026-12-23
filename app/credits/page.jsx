export const metadata = { title: 'Picture credits', description: 'Who painted and photographed the pictures on Bruin Lean.' };

const FILE = 'https://commons.wikimedia.org/wiki/File:';
const PAINTED = [
  ['orange-small', 'Orange', 'Ellen Isham Schutt', 'Pomological_Watercolor_POM00006394.jpg'],
  ['avocado-small', 'Avocado', 'M. Strange', 'Pomological_Watercolor_POM00004544.jpg'],
  ['blueberries-small', 'Blueberries', 'J. Marion Shull', 'Pomological_Watercolor_POM00006847.jpg'],
  ['cherries-small', 'Cherries', 'Bertha Heiges', 'Pomological_Watercolor_POM00004190.jpg'],
  ['pear-small', 'Pears', 'Deborah Griscom Passmore', 'Pomological_Watercolor_POM00006680.jpg'],
  ['salmon-small', 'Coho salmon', 'US government', 'Lake_Washington_Ship_Canal_Fish_Ladder_pamphlet_-_ocean_phase_Coho.jpg'],
];
const LICENSE = 'https://creativecommons.org/licenses/by/';
const PHOTOS = [
  ['Sow and cubs', 'Peter Pearsall, US Fish and Wildlife Service', 'Sow_and_cubs_(51101362627).jpg'],
  ['Sow and cubs on beach', 'Peter Pearsall, US Fish and Wildlife Service', 'Sow_and_cubs_on_beach_(51102084450).jpg'],
  ['Bear standing', 'Peter Pearsall, US Fish and Wildlife Service', 'Bear_standing_(51102086125).jpg'],
  ['Cliffs at Peter Strauss Ranch', 'Adriana, National Park Service', 'Cliffs_at_Peter_Strauss_Ranch_(54811898111).jpg', '4.0'],
  ['California Coastal National Monument', 'Bob Wick, Bureau of Land Management', 'California_Coastal_NM_(8758512099).jpg', '2.0'],
];

export default function Credits() {
  return (
    <div className="page narrow words">
      <h1>Picture credits</h1>
      <p className="lead">Everything here is free to use. We&rsquo;re thankful for the people who made it.</p>
      <h2>Painted food</h2>
      <p>The fruit comes from the US Department of Agriculture Pomological Watercolor Collection, painted long before color photos were common. Rare and Special Collections, National Agricultural Library, Beltsville, MD 20705. The paintings and the salmon drawing are in the public domain.</p>
      <ul className="credits">{PAINTED.map(([art, name, who, file]) => (
        <li key={file}><a href={FILE + file} target="_blank" rel="noreferrer"><img src={`/art/${art}.webp`} alt="" loading="lazy" /><b>{name}</b><span>{who}</span></a></li>
      ))}</ul>
      <h2>Bears and coast</h2>
      <p>We cut these photos out and carved them into three flat colors, so they look like a woodblock print. The bears are in the public domain. The two coast photos also come with a license, linked next to each one.</p>
      <ul>{PHOTOS.map(([name, who, file, license]) => <li key={file}><a className="link" href={FILE + file} target="_blank" rel="noreferrer">{name}</a>, {who}{license && <> (<a className="link" href={`${LICENSE}${license}/`} target="_blank" rel="noreferrer">CC BY {license}</a>)</>}</li>)}</ul>
      <h2>Letters</h2>
      <p>Pathway Extreme, Work Sans and Azeret Mono, all free fonts from Google Fonts.</p>
    </div>
  );
}
