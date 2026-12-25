import { Capacitor, registerPlugin } from '@capacitor/core';

const RongtaPrinter = registerPlugin('RongtaPrinter');

export async function getPairedPrinters() {
  if (!Capacitor.isNativePlatform()) {
    throw new Error('الطباعة المباشرة عبر البلوتوث متاحة في تطبيق Android فقط. ثبّت نسخة APK المحدّثة.');
  }
  const result = await RongtaPrinter.getPairedDevices();
  return result.devices || [];
}

export async function printEscPos({ deviceName, dataBase64 }) {
  if (!Capacitor.isNativePlatform()) {
    throw new Error('الطباعة المباشرة عبر البلوتوث متاحة في تطبيق Android فقط.');
  }
  return RongtaPrinter.print({ deviceName, dataBase64 });
}
