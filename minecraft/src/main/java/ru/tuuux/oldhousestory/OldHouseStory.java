package ru.tuuux.oldhousestory;

import com.mojang.logging.LogUtils;
import net.minecraft.network.chat.Component;
import net.minecraft.commands.Commands;
import net.neoforged.bus.api.SubscribeEvent;
import net.neoforged.fml.common.Mod;
import net.neoforged.neoforge.common.NeoForge;
import net.neoforged.neoforge.event.RegisterCommandsEvent;
import org.slf4j.Logger;

@Mod(OldHouseStory.MOD_ID)
public final class OldHouseStory {
    public static final String MOD_ID = "oldhousestory";
    public static final Logger LOGGER = LogUtils.getLogger();

    public OldHouseStory() {
        NeoForge.EVENT_BUS.register(this);
        LOGGER.info("Old House Story loaded.");
    }

    @SubscribeEvent
    public void onRegisterCommands(RegisterCommandsEvent event) {
        event.getDispatcher().register(
            Commands.literal("oldhouse")
                .executes(context -> {
                    context.getSource().sendSuccess(
                        () -> Component.literal("§6Старый дом §7— мод загружен. Сюжетный редактор TUUX готовится."),
                        false
                    );
                    return 1;
                })
        );
    }
}
