
import React, { useState } from "react";
import {
  Image,
  Modal,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  View,
  Dimensions,
  ImageSourcePropType,
  StyleProp,
  ImageStyle,
  ViewStyle,
} from "react-native";
import { IconSymbol } from "@/components/IconSymbol";

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get("window");

function resolveImageSource(
  source: string | number | ImageSourcePropType | undefined
): ImageSourcePropType {
  if (!source) return { uri: "" };
  if (typeof source === "string") return { uri: source };
  return source as ImageSourcePropType;
}

interface ZoomableImageProps {
  uri?: string | number;
  source?: ImageSourcePropType;
  style?: StyleProp<ImageStyle>;
  thumbnailStyle?: StyleProp<ImageStyle>;
  resizeMode?: "contain" | "cover" | "stretch" | "center";
}

export default function ZoomableImage({
  uri,
  source,
  style,
  thumbnailStyle,
  resizeMode = "cover",
}: ZoomableImageProps) {
  const [modalVisible, setModalVisible] = useState(false);

  const imageSource: ImageSourcePropType = source ?? (typeof uri === 'number' ? uri : resolveImageSource(uri as string | undefined));

  const handlePress = () => {
    console.log("[ZoomableImage] User tapped image to zoom");
    setModalVisible(true);
  };

  const handleClose = () => {
    console.log("[ZoomableImage] User closed zoom modal");
    setModalVisible(false);
  };

  return (
    <>
      <TouchableOpacity onPress={handlePress} activeOpacity={0.9}>
        <Image
          source={imageSource}
          style={[style, thumbnailStyle]}
          resizeMode={resizeMode}
        />
      </TouchableOpacity>

      <Modal
        visible={modalVisible}
        transparent
        animationType="fade"
        onRequestClose={handleClose}
        statusBarTranslucent
      >
        <View style={styles.modalOverlay}>
          <ScrollView
            style={styles.scrollView}
            contentContainerStyle={styles.scrollContent}
            maximumZoomScale={5}
            minimumZoomScale={1}
            showsHorizontalScrollIndicator={false}
            showsVerticalScrollIndicator={false}
            centerContent
            bouncesZoom
          >
            <Image
              source={imageSource}
              style={styles.fullImage}
              resizeMode="contain"
            />
          </ScrollView>

          <TouchableOpacity style={styles.closeButton} onPress={handleClose}>
            <View style={styles.closeButtonInner}>
              <IconSymbol
                ios_icon_name="xmark"
                android_material_icon_name="close"
                size={20}
                color="#FFFFFF"
              />
            </View>
          </TouchableOpacity>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  modalOverlay: {
    flex: 1,
    backgroundColor: "#000000",
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: "center",
    alignItems: "center",
    minHeight: SCREEN_HEIGHT,
  },
  fullImage: {
    width: SCREEN_WIDTH,
    height: SCREEN_HEIGHT,
  },
  closeButton: {
    position: "absolute",
    top: 56,
    right: 20,
    zIndex: 10,
  },
  closeButtonInner: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "rgba(0,0,0,0.6)",
    justifyContent: "center",
    alignItems: "center",
  },
});
