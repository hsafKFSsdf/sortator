import React, { useCallback, useEffect, useState } from 'react';
import {
  Modal,
  SafeAreaView,
  StyleSheet,
  TouchableOpacity,
  View,
} from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

export default function FullscreenPhotoModal({ asset, onClose }) {
  const visible = Boolean(asset);
  const [zoomed, setZoomed] = useState(false);

  const scale = useSharedValue(1);
  const savedScale = useSharedValue(1);
  const translateX = useSharedValue(0);
  const translateY = useSharedValue(0);
  const savedTranslateX = useSharedValue(0);
  const savedTranslateY = useSharedValue(0);

  const resetZoom = useCallback(() => {
    scale.value = withTiming(1, { duration: 160 });
    savedScale.value = 1;
    translateX.value = withTiming(0, { duration: 160 });
    translateY.value = withTiming(0, { duration: 160 });
    savedTranslateX.value = 0;
    savedTranslateY.value = 0;
    setZoomed(false);
  }, [scale, savedScale, translateX, translateY, savedTranslateX, savedTranslateY]);

  useEffect(() => {
    if (visible) {
      resetZoom();
    }
  }, [asset?.id, visible, resetZoom]);

  const toggleDoubleTapZoom = useCallback(() => {
    if (savedScale.value > 1.05) {
      resetZoom();
    } else {
      scale.value = withTiming(2.4, { duration: 180 });
      savedScale.value = 2.4;
      setZoomed(true);
    }
  }, [resetZoom, scale, savedScale]);

  const pinchGesture = Gesture.Pinch()
    .onUpdate((event) => {
      const next = Math.min(Math.max(savedScale.value * event.scale, 1), 4.5);
      scale.value = next;
    })
    .onEnd(() => {
      if (scale.value <= 1.05) {
        runOnJS(resetZoom)();
      } else {
        savedScale.value = scale.value;
        runOnJS(setZoomed)(true);
      }
    });

  const panGesture = Gesture.Pan()
    .onUpdate((event) => {
      if (savedScale.value <= 1) return;
      translateX.value = savedTranslateX.value + event.translationX;
      translateY.value = savedTranslateY.value + event.translationY;
    })
    .onEnd(() => {
      if (savedScale.value <= 1) {
        translateX.value = withTiming(0, { duration: 120 });
        translateY.value = withTiming(0, { duration: 120 });
        savedTranslateX.value = 0;
        savedTranslateY.value = 0;
      } else {
        savedTranslateX.value = translateX.value;
        savedTranslateY.value = translateY.value;
      }
    });

  const doubleTapGesture = Gesture.Tap()
    .numberOfTaps(2)
    .maxDuration(260)
    .onEnd((_event, success) => {
      if (success) {
        runOnJS(toggleDoubleTapZoom)();
      }
    });

  const composedGesture = Gesture.Exclusive(
    doubleTapGesture,
    Gesture.Simultaneous(pinchGesture, panGesture)
  );

  const animatedImageStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: translateX.value },
      { translateY: translateY.value },
      { scale: scale.value },
    ],
  }));

  if (!visible) return null;

  return (
    <Modal
      visible={visible}
      animationType="fade"
      transparent={false}
      onRequestClose={onClose}
    >
      <SafeAreaView style={styles.container}>
        <View style={styles.topBar}>
          {zoomed ? (
            <TouchableOpacity
              style={styles.iconBtn}
              onPress={resetZoom}
              accessibilityLabel="Resetează zoom"
            >
              <Ionicons name="contract-outline" size={18} color="#FFFFFF" />
            </TouchableOpacity>
          ) : (
            <View style={styles.spacer} />
          )}

          <TouchableOpacity
            style={styles.iconBtn}
            onPress={onClose}
            accessibilityLabel="Închide"
          >
            <Ionicons name="close" size={20} color="#FFFFFF" />
          </TouchableOpacity>
        </View>

        <GestureDetector gesture={composedGesture}>
          <View style={styles.canvas}>
            <Animated.View style={[styles.imageWrap, animatedImageStyle]}>
              <Image
                source={{ uri: asset.uri }}
                style={styles.image}
                contentFit="contain"
                cachePolicy="memory-disk"
                transition={0}
              />
            </Animated.View>
          </View>
        </GestureDetector>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000000',
  },
  topBar: {
    position: 'absolute',
    top: 48,
    left: 14,
    right: 14,
    zIndex: 20,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  spacer: {
    width: 38,
    height: 38,
  },
  iconBtn: {
    width: 38,
    height: 38,
    backgroundColor: 'rgba(10, 10, 10, 0.78)',
    borderWidth: 1,
    borderColor: '#3F3F46',
    alignItems: 'center',
    justifyContent: 'center',
  },
  canvas: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  imageWrap: {
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  image: {
    width: '100%',
    height: '100%',
  },
});