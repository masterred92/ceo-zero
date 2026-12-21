import {compareEconomies,defaultEconomy} from '../economy.js';
const stressed={...defaultEconomy,openingCash:7500000,monthlyRevenue:11000000,monthlySuppliers:5000000};
console.log(JSON.stringify({units:'integer USD cents',base:{assumptions:defaultEconomy,results:compareEconomies()},stress:{assumptions:stressed,results:compareEconomies(stressed)}},null,2));
