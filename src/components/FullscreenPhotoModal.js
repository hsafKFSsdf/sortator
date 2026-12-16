import React, { useEffect } from 'react';
import {
  Modal,
  SafeAreaView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { SCREEN_HEIGHT, SCREEN_WIDTH } from '../constants/sortator';

export default function FullscreenPhotoModal({ asset, onClose }) {
  const modalScale = useSharedValue(1);
  const savedModalScale = useSharedValue(1);
  const modalPanX = useSharedValue(0);
  const modalPanY = useSharedValue(0);
  const savedModalPanX = useSharedValue(0);
  const savedModalPanY = useSharedValue(0);

  useEffect(() => {
    modalScale.value = 1;
    savedModalScale.value = 1;
    modalPanX.value = 0;
    modalPanY.value = 0;
    savedModalPanX.value = 0;
    savedModalPanY.value = 0;
  }, [asset?.id, modalScale, savedModalScale, modalPanX, modalPanY, savedModalPanX, savedModalPanY]);

  const pinchGesture = Gesture.Pinch()
    .onUpdate((event) => {
      modalScale.value = Math.min(Math.max(savedModalScale.value * event.scale, 1), 5);
    })
    .onEnd(() => {
      savedModalScale.value = modalScale.value;
      if (modalScale.value <= 1.05) {
        modalScale.value = withSpring(1);
        savedModalScale.value = 1;
        modalPanX.value = withSpring(0);
        modalPanY.value = withSpring(0);
        savedModalPanX.value = 0;
        savedModalPanY.value = 0;
      }
    });

  const panGesture = Gesture.Pan()
    .minDistance(10)
    .onUpdate((event) => {
      if (savedModalScale.value > 1.02 || modalScale.value > 1.02) {
        modalPanX.value = savedModalPanX.value + event.translationX;
        modalPanY.value = savedModalPanY.value + event.translationY;
      }
    })
    .onEnd(() => {
      savedModalPanX.value = modalPanX.value;
      savedModalPanY.value = modalPanY.value;
    });

  const tapCloseGesture = Gesture.Tap()
    .maxDuration(220)
    .maxDistance(8)
    .onEnd((_event, success) => {
      if (success) {
        runOnJS(onClose)();
      }
    });

  const photoGesture = Gesture.Exclusive(
    Gesture.Simultaneous(pinchGesture, panGesture),
    tapCloseGesture
  );

  const zoomStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: modalPanX.value },
      { translateY: modalPanY.value },
      { scale: modalScale.value },
    ],
  }));

  return (
    <Modal
      visible={Boolean(asset)}
      animationType="fade"
      transparent={false}
      onRequestClose={onClose}
    >
      <GestureHandlerRootView style={styles.fullscreenRoot}>
        <SafeAreaView style={styles.fullscreenSafe}>
          <View style={styles.fullscreenTopBar}>
            <Text style={styles.fullscreenHint}>
              Fullscreen • Pinch pentru zoom • Atinge pentru a ieși
            </Text>
            <TouchableOpacity
              style={styles.closeIconBtn}
              onPress={onClose}
              accessibilityLabel="Închide"
            >
              <Ionicons name="close" size={18} color="#E5E7EB" />
            </TouchableOpacity>
          </View>

          <GestureDetector gesture={photoGesture}>
            <View style={styles.fullscreenStage}>
              {asset?.uri ? (
                <Animated.View style={[styles.fullscreenPhotoWrap, zoomStyle]}>
                  <Image
                    key={`fs-${asset.id}`}
                    source={{ uri: asset.uri }}
                    style={styles.photo}
                    contentFit="contain"
                    cachePolicy="memory-disk"
                  />
                </Animated.View>
              ) : null}
            </View>
          </GestureDetector>
        </SafeAreaView>
      </GestureHandlerRootView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fullscreenRoot: { flex: 1, backgroundColor: '#000000' },
  fullscreenSafe: { flex: 1, backgroundColor: '#000000' },
  fullscreenTopBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  fullscreenHint: { color: '#D1D5DB', fontSize: 12, fontWeight: '600' },
  closeIconBtn: {
    width: 36,
    height: 32,
    backgroundColor: '#272B33',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
  },
  fullscreenStage: { flex: 1, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  fullscreenPhotoWrap: { width: SCREEN_WIDTH, height: SCREEN_HEIGHT * 0.78 },
  photo: { width: '100%', height: '100%' },
});