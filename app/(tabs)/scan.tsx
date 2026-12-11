import { CameraView, useCameraPermissions } from 'expo-camera';
import type { BarcodeScanningResult } from 'expo-camera';
import { File } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { Image, Platform, Text, View } from 'react-native';
import { Action, Choice, Field } from '../../components/ForestControls';
import { Screen } from '../../components/Screen';
import { IreneLoading } from '../../components/IreneLoading';
import { analyzeMeal, createDraft, lookupBarcode, useMealDraft } from '../../lib/meal-scan';
import type { ScanInput } from '../../lib/meal-scan';
import { useProfile } from '../../lib/profile';

const modes = ['Photo Scan', 'Barcode', 'Describe Meal'] as const;
type Mode = typeof modes[number];
type Photo = { uri: string; width: number };

async function compress(photo: Photo) {
  const context = ImageManipulator.manipulate(photo.uri);
  if (photo.width > 800) context.resize({ width: 800 });
  const frame = await context.renderAsync();
  const saved = await frame.saveAsync({ compress: 0.7, format: SaveFormat.JPEG, base64: true });
  const base64 = saved.base64 ?? (Platform.OS === 'web' ? undefined : await new File(saved.uri).base64());
  if (!base64) throw new Error('Could not read the photo.');
  return { uri: saved.uri, base64 };
}

export default function Scan() {
  const router = useRouter();
  const profile = useProfile();
  const setDraft = useMealDraft((state) => state.setDraft);
  const camera = useRef<CameraView>(null);
  const inFlight = useRef(false);
  const handledBarcode = useRef(false);
  const [permission, requestPermission] = useCameraPermissions();
  const [focused, setFocused] = useState(false);
  const [mode, setMode] = useState<Mode>('Photo Scan');
  const [flash, setFlash] = useState(false);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [photo, setPhoto] = useState<Photo>();
  const [description, setDescription] = useState('');
  const [barcode, setBarcode] = useState('');
  const [message, setMessage] = useState('');

  useFocusEffect(useCallback(() => {
    setFocused(true);
    return () => { setFocused(false); setReady(false); };
  }, []));

  function switchMode(next: Mode) {
    if (next === mode || inFlight.current) return;
    handledBarcode.current = false;
    setReady(false);
    setBarcode('');
    setPhoto(undefined);
    setDescription('');
    setMessage('');
    setMode(next);
  }

  async function run(work: () => Promise<void>) {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setMessage('');
    try { await work(); } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Something went wrong. Try again.');
    } finally {
      setBusy(false);
      inFlight.current = false;
    }
  }

  async function review(input: ScanInput, uri?: string) {
    if (!profile.data?.id) throw new Error('Could not load your profile. Try again.');
    setAnalyzing(true);
    try {
      const meal = await analyzeMeal(input);
      setDraft(createDraft(profile.data.id, meal, input, uri));
      router.push('/meal-review');
    } finally {
      setAnalyzing(false);
    }
  }

  function scanBarcode({ data }: BarcodeScanningResult) {
    if (handledBarcode.current || inFlight.current) return;
    handledBarcode.current = true;
    setBarcode(data);
    void run(async () => {
      const product = await lookupBarcode(data);
      if (product) setDescription(product);
      else setMessage('Product not found. Enter the product and amount you ate.');
    });
  }

  return (
    <Screen title="Scan">
      <View className="flex-row flex-wrap gap-2">
        {modes.map((item) => <Choice key={item} label={item} selected={mode === item} onPress={() => switchMode(item)} />)}
      </View>
      {mode !== 'Describe Meal' && !barcode && !photo && <>
        {permission?.granted && focused ? (
          <View className="overflow-hidden rounded-3xl border border-border bg-surface" style={{ height: 320 }}>
            <CameraView key={mode} ref={camera} style={{ flex: 1 }} facing="back" enableTorch={flash}
              onCameraReady={() => setReady(true)} onMountError={() => setMessage('Camera unavailable. Choose a photo or describe your meal.')}
              barcodeScannerSettings={{ barcodeTypes: ['ean13', 'ean8', 'upc_a', 'upc_e', 'itf14'] }}
              onBarcodeScanned={mode === 'Barcode' ? scanBarcode : undefined} />
          </View>
        ) : !permission?.granted ? <>
          <Text className="text-sm text-textSecondary">Irene uses the camera to scan meal photos and food barcodes.</Text>
          <Action label="Enable camera" secondary onPress={() => void run(async () => {
          if (permission && !permission.canAskAgain) throw new Error('Enable the camera in device settings so Irene can scan meals and barcodes, or choose a photo.');
          await requestPermission();
        })} /></> : null}
        {permission?.granted && <Choice label={flash ? 'Flash on' : 'Flash off'} selected={flash} onPress={() => setFlash(!flash)} />}
        {mode === 'Photo Scan' && permission?.granted && <Action label="Take photo" disabled={!ready || busy} onPress={() => void run(async () => {
          const captured = await camera.current?.takePictureAsync({ quality: 1 });
          if (captured) setPhoto(captured);
        })} />}
        {mode === 'Barcode' && <Text className="text-textSecondary">Point the camera at a product barcode.</Text>}
      </>}
      {mode === 'Photo Scan' && <>
        {photo && <Image source={{ uri: photo.uri }} accessibilityLabel="Meal photo" resizeMode="cover" className="h-64 w-full rounded-3xl" />}
        <Action label={photo ? 'Choose another photo' : 'Choose a photo'} secondary disabled={busy} onPress={() => void run(async () => {
          const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'] });
          if (!result.canceled) setPhoto(result.assets[0]);
        })} />
        {photo && <>
          <Action label="Analyze photo" busy={busy} onPress={() => void run(async () => {
            const compressed = await compress(photo);
            await review({ imageBase64: compressed.base64 }, compressed.uri);
          })} />
          <Action label="Retake photo" secondary disabled={busy} onPress={() => { setReady(false); setPhoto(undefined); }} />
        </>}
      </>}
      {(mode === 'Describe Meal' || barcode) && <>
        <Field label={barcode ? 'Product and portion eaten' : 'Describe your meal and portion'} multiline
          value={description} editable={!busy} maxLength={1500} onChangeText={setDescription} />
        <Action label="Ask Irene" busy={busy} disabled={!description.trim()}
          onPress={() => void run(() => review({ textDescription: description.trim() }))} />
      </>}
      {barcode ? <Action label="Scan another barcode" secondary disabled={busy} onPress={() => {
        handledBarcode.current = false; setReady(false); setBarcode(''); setDescription(''); setMessage('');
      }} /> : null}
      {analyzing && <IreneLoading label="Irene is estimating your meal nutrition" />}
      {message ? <Text accessibilityRole="alert" className="text-textSecondary">{message}</Text> : null}
    </Screen>
  );
}
