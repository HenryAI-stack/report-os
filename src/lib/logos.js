// Connector logos, taken from each product's homepage (favicon / site icon), shown on KPI tiles.
// Add a file to src/assets/logos and an entry here to give another connector a logo.
import logicmonitor from '../assets/logos/logicmonitor.png';
import datadog from '../assets/logos/datadog.svg';
import peopleos from '../assets/logos/peopleos.svg';
import servicenow from '../assets/logos/servicenow.png';

export const LOGOS = { logicmonitor, datadog, peopleos, servicenow, 'servicenow-report': servicenow };
export const logoFor = (type) => LOGOS[type] || null;
