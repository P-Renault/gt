/* Conversión UTM WGS-84 (hemisferio sur) a coordenadas geográficas EPSG:4326. */
(()=>{'use strict';
function utmToLatLon(easting,northing,zone){
 const E=Number(easting),N=Number(northing),Z=Number(zone);
 if(!Number.isFinite(E)||!Number.isFinite(N)||![18,19].includes(Z))throw new Error('Coordenadas UTM inválidas. Selecciona huso 18 o 19 Sur.');
 if(E<100000||E>900000||N<0||N>10000000)throw new Error('Este o Norte fuera del rango UTM esperado.');
 const a=6378137, eccSquared=0.0066943799901413165, k0=0.9996;
 const eccPrimeSquared=eccSquared/(1-eccSquared), x=E-500000, y=N-10000000;
 const lonOrigin=(Z-1)*6-180+3;
 const M=y/k0, mu=M/(a*(1-eccSquared/4-3*eccSquared*eccSquared/64-5*Math.pow(eccSquared,3)/256));
 const e1=(1-Math.sqrt(1-eccSquared))/(1+Math.sqrt(1-eccSquared));
 const J1=3*e1/2-27*Math.pow(e1,3)/32, J2=21*e1*e1/16-55*Math.pow(e1,4)/32;
 const J3=151*Math.pow(e1,3)/96, J4=1097*Math.pow(e1,4)/512;
 const fp=mu+J1*Math.sin(2*mu)+J2*Math.sin(4*mu)+J3*Math.sin(6*mu)+J4*Math.sin(8*mu);
 const sinFp=Math.sin(fp), cosFp=Math.cos(fp), tanFp=Math.tan(fp);
 const C1=eccPrimeSquared*cosFp*cosFp, T1=tanFp*tanFp;
 const R1=a*(1-eccSquared)/Math.pow(1-eccSquared*sinFp*sinFp,1.5);
 const N1=a/Math.sqrt(1-eccSquared*sinFp*sinFp), D=x/(N1*k0);
 const lat=fp-(N1*tanFp/R1)*(D*D/2-(5+3*T1+10*C1-4*C1*C1-9*eccPrimeSquared)*Math.pow(D,4)/24+(61+90*T1+298*C1+45*T1*T1-252*eccPrimeSquared-3*C1*C1)*Math.pow(D,6)/720);
 const lon=(D-(1+2*T1+C1)*Math.pow(D,3)/6+(5-2*C1+28*T1-3*C1*C1+8*eccPrimeSquared+24*T1*T1)*Math.pow(D,5)/120)/cosFp;
 const latitude=lat*180/Math.PI, longitude=lonOrigin+lon*180/Math.PI;
 if(latitude>0||latitude< -80||longitude< -78||longitude> -66)throw new Error('La coordenada no corresponde al área esperada de Chile para el huso seleccionado.');
 return {lat:latitude,lng:longitude,epsg:Z===18?32718:32719};
}

function latLonToUtm(latitude,longitude,zone){
 const lat=Number(latitude),lon=Number(longitude),Z=Number(zone);
 if(!Number.isFinite(lat)||!Number.isFinite(lon)||lat>0||lat< -80||![18,19].includes(Z))throw new Error('Latitud/longitud no válida para UTM Sur.');
 const a=6378137,eccSquared=0.0066943799901413165,k0=0.9996,eccPrimeSquared=eccSquared/(1-eccSquared);
 const latRad=lat*Math.PI/180,lonRad=lon*Math.PI/180,lonOrigin=((Z-1)*6-180+3)*Math.PI/180;
 const N=a/Math.sqrt(1-eccSquared*Math.sin(latRad)**2),T=Math.tan(latRad)**2,C=eccPrimeSquared*Math.cos(latRad)**2,A=Math.cos(latRad)*(lonRad-lonOrigin);
 const M=a*((1-eccSquared/4-3*eccSquared**2/64-5*eccSquared**3/256)*latRad-(3*eccSquared/8+3*eccSquared**2/32+45*eccSquared**3/1024)*Math.sin(2*latRad)+(15*eccSquared**2/256+45*eccSquared**3/1024)*Math.sin(4*latRad)-(35*eccSquared**3/3072)*Math.sin(6*latRad));
 const E=k0*N*(A+(1-T+C)*A**3/6+(5-18*T+T*T+72*C-58*eccPrimeSquared)*A**5/120)+500000;
 const North=k0*(M+N*Math.tan(latRad)*(A*A/2+(5-T+9*C+4*C*C)*A**4/24+(61-58*T+T*T+600*C-330*eccPrimeSquared)*A**6/720))+10000000;
 return {northing:North,easting:E,zone:Z};
}
window.GeotraciaCRS={utmToLatLon,latLonToUtm};
})();