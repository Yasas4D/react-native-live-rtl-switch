#import "LiveRtlSwitch.h"

#import <React/RCTFabricSurface.h>
#import <React/RCTI18nUtil.h>
#import <React/RCTSurfaceHostingView.h>
#import <React/RCTUtils.h>
#import <UIKit/UIKit.h>

#import <react/renderer/scheduler/SurfaceHandler.h>

using namespace facebook::react;

/**
 * `I18nManager.forceRTL` only stores a flag: React Native reads it when a surface starts, and
 * again only when the surface's layout context is refreshed (a Dynamic Type change). Until then
 * the running surface keeps its old root direction and left/right swap - which is why changing
 * to or from an RTL language normally needs a restart.
 *
 * `applyLayoutDirection` stores the flag and pushes the direction React Native itself resolves
 * for it (RCTI18nUtil) to every running Fabric surface: the same values RCTFabricSurface would
 * compute on its own next refresh, so the two never disagree.
 *
 * Horizontal scroll views need nothing on iOS: they are mirrored with the layout.
 */
@implementation LiveRtlSwitch

static void LRSCollectSurfaces(UIView *view, NSMutableArray<RCTFabricSurface *> *surfaces)
{
  if ([view isKindOfClass:[RCTSurfaceHostingView class]]) {
    id<RCTSurfaceProtocol> surface = ((RCTSurfaceHostingView *)view).surface;

    if ([(NSObject *)surface isKindOfClass:[RCTFabricSurface class]] &&
        ![surfaces containsObject:(RCTFabricSurface *)surface]) {
      [surfaces addObject:(RCTFabricSurface *)surface];
    }
    // A surface does not host another surface.
    return;
  }

  for (UIView *subview in view.subviews) {
    LRSCollectSurfaces(subview, surfaces);
  }
}

static NSArray<RCTFabricSurface *> *LRSRunningSurfaces(void)
{
  NSMutableArray<RCTFabricSurface *> *surfaces = [NSMutableArray new];

  for (UIScene *scene in RCTSharedApplication().connectedScenes) {
    if (![scene isKindOfClass:[UIWindowScene class]]) {
      continue;
    }

    for (UIWindow *window in ((UIWindowScene *)scene).windows) {
      LRSCollectSurfaces(window, surfaces);
    }
  }

  return surfaces;
}

- (void)applyLayoutDirection:(BOOL)isRTL
                     resolve:(RCTPromiseResolveBlock)resolve
                      reject:(RCTPromiseRejectBlock)reject
{
  // The surfaces and their views are main-thread objects.
  dispatch_async(dispatch_get_main_queue(), ^{
    RCTI18nUtil *i18nUtil = [RCTI18nUtil sharedInstance];

    // allowRTL first: forceRTL has no effect on some configurations while RTL is not allowed.
    [i18nUtil allowRTL:YES];
    [i18nUtil forceRTL:isRTL];

    // What React Native resolves from the stored flags - the same expression RCTFabricSurface uses.
    BOOL resolvedRTL = [i18nUtil isRTL];
    BOOL swapLeftAndRight = resolvedRTL && [i18nUtil doLeftAndRightSwapInRTL];

    for (RCTFabricSurface *surface in LRSRunningSurfaces()) {
      const SurfaceHandler &surfaceHandler = [surface surfaceHandler];

      auto layoutConstraints = surfaceHandler.getLayoutConstraints();
      layoutConstraints.layoutDirection =
          resolvedRTL ? LayoutDirection::RightToLeft : LayoutDirection::LeftToRight;

      auto layoutContext = surfaceHandler.getLayoutContext();
      layoutContext.swapLeftAndRightInRTL = swapLeftAndRight;

      // Commits the root with the new constraints and lays the tree out again; a no-op when
      // nothing changed.
      surfaceHandler.constraintLayout(layoutConstraints, layoutContext);
    }

    resolve(@(resolvedRTL));
  });
}

- (void)captureHorizontalScrollPositions:(RCTPromiseResolveBlock)resolve
                                  reject:(RCTPromiseRejectBlock)reject
{
  resolve(@0);
}

- (void)restoreHorizontalScrollPositions:(RCTPromiseResolveBlock)resolve
                                  reject:(RCTPromiseRejectBlock)reject
{
  resolve(nil);
}

- (std::shared_ptr<facebook::react::TurboModule>)getTurboModule:
    (const facebook::react::ObjCTurboModule::InitParams &)params
{
  return std::make_shared<facebook::react::NativeLiveRtlSwitchSpecJSI>(params);
}

+ (NSString *)moduleName
{
  return @"LiveRtlSwitch";
}

@end
